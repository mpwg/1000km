// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{Frame, Phase, Rally, Record, Seat, wasm};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct Identity {
    id: String,
    seed: u32,
}

#[derive(Deserialize, Serialize)]
struct Save {
    schema: u8,
    id: String,
    bots: Vec<bool>,
    votes: Vec<Seat>,
    record: Record,
}

#[derive(Serialize)]
struct Match {
    save: Save,
    frame: Frame,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Request {
    Begin {
        identity: Identity,
        bots: Vec<bool>,
        teams: bool,
        start: Seat,
        extension: bool,
    },
    Restore {
        save: Save,
    },
    Advance {
        save: Save,
        seat: Seat,
        action: Action,
        identity: Identity,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Action {
    id: String,
    revision: usize,
    choice: Choice,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Choice {
    Play(usize),
    Vote(Vote),
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Vote {
    Rematch,
}

pub(super) fn valid_id(id: &str) -> bool {
    id.len() == 32
        && id
            .bytes()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

impl Save {
    fn begin(
        identity: Identity,
        bots: Vec<bool>,
        teams: bool,
        start: Seat,
        extension: bool,
    ) -> Self {
        Self {
            schema: 2,
            id: identity.id,
            record: Record {
                seed: identity.seed,
                count: bots.len(),
                teams,
                start,
                extension,
                moves: vec![],
            },
            bots,
            votes: vec![],
        }
    }

    fn restore(&self) -> Option<Rally> {
        if self.schema != 2
            || !valid_id(&self.id)
            || self.bots.first() != Some(&false)
            || self.bots.len() != self.record.count
            || self.votes.len() >= self.humans()
            || self.votes.iter().enumerate().any(|(i, seat)| {
                self.bots.get(*seat) != Some(&false) || self.votes[..i].contains(seat)
            })
        {
            return None;
        }
        let rally = self.record.replay_rally()?;
        if !self.votes.is_empty() && !matches!(rally.phase, Phase::Finished(_)) {
            return None;
        }
        Some(rally)
    }

    fn humans(&self) -> usize {
        self.bots.iter().filter(|&&bot| !bot).count()
    }

    // The host binds a seat to its data channel. Never trust a client's seat or resulting board.
    fn apply(mut self, seat: Seat, action: Action, identity: Identity) -> Option<Match> {
        if self.id != action.id || self.record.moves.len() != action.revision {
            return None;
        }
        let mut rally = self.restore()?;
        match action.choice {
            Choice::Play(index) => {
                if !rally.apply(seat, index) {
                    return None;
                }
                self.record.moves.push((seat, index));
            }
            Choice::Vote(Vote::Rematch) => {
                if !matches!(rally.phase, Phase::Finished(_))
                    || self.bots.get(seat) != Some(&false)
                    || self.votes.contains(&seat)
                {
                    return None;
                }
                self.votes.push(seat);
                if self.votes.len() == self.humans() {
                    if self.id == identity.id {
                        return None;
                    }
                    let start = (self.record.start + 1) % self.bots.len();
                    return Self::begin(
                        identity,
                        self.bots,
                        self.record.teams,
                        start,
                        self.record.extension,
                    )
                    .resume();
                }
            }
        }
        Some(Match {
            save: self,
            frame: rally.frame(),
        })
    }

    fn resume(self) -> Option<Match> {
        let frame = self.restore()?.frame();
        Some(Match { save: self, frame })
    }
}

fn evaluate(bytes: &[u8]) -> Option<Match> {
    match serde_json::from_slice(bytes).ok()? {
        Request::Begin {
            identity,
            bots,
            teams,
            start,
            extension,
        } => Save::begin(identity, bots, teams, start, extension).resume(),
        Request::Restore { save } => save.resume(),
        Request::Advance {
            save,
            seat,
            action,
            identity,
        } => save.apply(seat, action, identity),
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_match() -> u32 {
    wasm::write_output(wasm::INPUT.with_borrow(|bytes| evaluate(bytes)))
}

#[cfg(test)]
mod tests {
    use super::{
        super::wasm::{INPUT, OUTPUT},
        rally_match,
    };
    use serde_json::{Value, json};

    const ID: &str = "0123456789abcdef0123456789abcdef";
    const NEXT: &str = "11111111111111111111111111111111";

    fn execute(request: Value) -> Value {
        INPUT.with_borrow_mut(|bytes| *bytes = serde_json::to_vec(&request).unwrap());
        let length = rally_match();
        OUTPUT.with_borrow(|bytes| serde_json::from_slice(&bytes[..length as usize]).unwrap())
    }

    fn begin() -> Value {
        execute(
            json!({"type":"begin","identity":{"id":ID,"seed":101},"bots":[false,false,true,true],"teams":true,"start":0,"extension":false}),
        )
    }

    fn action(state: &Value, seat: usize, choice: Value) -> Value {
        execute(
            json!({"type":"advance","save":state["save"],"seat":seat,"identity":{"id":NEXT,"seed":12},
          "action":{"id":ID,"revision":state["frame"]["board"]["revision"],"choice":choice}}),
        )
    }

    #[test]
    fn old_or_inconsistent_saves_never_resume() {
        let game = begin();
        assert_eq!(game["save"]["schema"], 2);
        let mut save = game["save"].clone();
        assert_eq!(execute(json!({"type":"restore","save":save})), game);
        for (field, invalid) in [
            ("schema", json!(1)),
            ("votes", json!([1])),
            ("bots", json!([false, true])),
            ("id", json!("invalid")),
        ] {
            save = game["save"].clone();
            save[field] = invalid;
            assert!(execute(json!({"type":"restore","save":save})).is_null());
        }
    }

    #[test]
    fn actions_require_the_live_match_revision_and_the_bound_seat() {
        let game = begin();
        assert!(action(&game, 1, json!(0)).is_null());
        let next = action(&game, 0, json!(0));
        assert_eq!(next["save"]["record"]["moves"], json!([[0, 0]]));
        assert!(action(&next, 1, json!("rematch")).is_null());
        for (id, revision) in [(NEXT, 1), (ID, 0)] {
            assert!(execute(json!({"type":"advance","save":next["save"],"seat":1,"identity":{"id":NEXT,"seed":12},
                "action":{"id":id,"revision":revision,"choice":0}})).is_null());
        }
    }

    #[test]
    fn only_a_unanimous_human_vote_rotates_the_start_and_resets_progress() {
        let mut game = begin();
        while let Some(seat) = game["frame"]["board"]["actor"].as_u64() {
            game = action(&game, seat as usize, game["frame"]["bot"].clone());
        }
        let waiting = action(&game, 0, json!("rematch"));
        assert_eq!(waiting["save"]["votes"], json!([0]));
        for seat in [0, 2, 4] {
            assert!(action(&waiting, seat, json!("rematch")).is_null());
        }
        let next = action(&waiting, 1, json!("rematch"));
        assert_eq!(next["save"]["id"], NEXT);
        assert_eq!(next["frame"]["board"]["actor"], 1);
        assert_eq!(next["save"]["record"]["moves"], json!([]));
        assert_eq!(next["save"]["votes"], json!([]));
    }
}
