// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{
    Board, Car, Card, Course, HAND_SIZE, Private, Route, Seat, Side, cards::INVENTORY,
    matches::valid_id, wasm,
};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize)]
struct Packet {
    seat: Seat,
    bots: Vec<bool>,
    teams: bool,
    extension: bool,
    game: Snapshot,
}

#[derive(Deserialize, Serialize)]
struct Snapshot {
    id: String,
    votes: Vec<Seat>,
    board: Board,
    #[serde(flatten)]
    private: Private,
}

fn valid_car(car: &Car, sides: usize, goal: u16) -> bool {
    let mut km = 0;
    for card in &car.distances {
        let Some(distance) = card.distance() else {
            return false;
        };
        if km >= goal {
            return false;
        }
        km += distance;
    }
    car.km == km
        && (1..=sides).contains(&car.rank)
        && car.trumps.iter().all(|card| card.is_trump())
        && car.blitz.iter().all(|card| car.trumps.contains(card))
}

fn valid_move(
    route: Route,
    card: Option<Card>,
    target: Option<Side>,
    delta: u16,
    sides: usize,
) -> bool {
    if (route == Route::Attack) != target.is_some() || target.is_some_and(|id| id >= sides) {
        return false;
    }
    if route == Route::Drive {
        return delta != 0 && card.and_then(Card::distance) == Some(delta);
    }
    delta == 0
        && match route {
            Route::Extend | Route::Finish | Route::Yield => card.is_none(),
            Route::Trump | Route::Blitz => card.is_some_and(Card::is_trump),
            Route::Attack => card.and_then(Card::hazard).is_some(),
            _ => card.is_some(),
        }
}

impl Packet {
    // Check types, indices and public consistency without requiring another seat's hand or seed.
    fn valid(&self) -> bool {
        let game = &self.game;
        let board = &game.board;
        let view = &game.private;
        let seats = self.bots.len();
        let sides = if self.teams { 2 } else { seats };
        let course = match (self.teams, self.extension, board.extended_by) {
            (true, false, None) if seats == 4 => Course::Teams,
            (false, true, Some(id)) if id < sides => Course::Extended(id),
            (false, true, None) => Course::Optional,
            (false, false, None) => Course::Solo,
            _ => return false,
        };
        let active = board.actor == Some(self.seat);
        (2..=4).contains(&seats)
            && self.seat < seats
            && valid_id(&game.id)
            && board.goal == course.goal()
            && board.remaining <= INVENTORY.iter().map(|(_, n)| n).sum()
            && board.actor.is_none_or(|actor| actor < seats)
            && board
                .reaction
                .is_none_or(|actor| actor < seats && board.actor.is_some())
            && board
                .winner
                .is_none_or(|id| id < sides && board.actor.is_none())
            && (!board.extending || (matches!(course, Course::Optional) && board.actor.is_some()))
            && board.sides.len() == sides
            && board
                .sides
                .iter()
                .all(|car| valid_car(car, sides, board.goal))
            && board
                .events
                .iter()
                .all(|e| e.actor < seats && valid_move(e.route, e.card, e.target, e.delta, sides))
            && game
                .votes
                .iter()
                .all(|&id| self.bots.get(id) == Some(&false) && board.actor.is_none())
            && view.hand.len() <= HAND_SIZE + 1
            && view.preferred.is_some() == active
            && view
                .preferred
                .is_none_or(|index| index < view.options.len())
            && (active || view.options.is_empty())
            && view.options.iter().all(|o| {
                let card = match o.slot {
                    Some(index) if index < view.hand.len() => Some(view.hand[index]),
                    Some(_) => return false,
                    None => None,
                };
                valid_move(o.route, card, o.target, o.delta, sides)
            })
    }
}

fn accepts(bytes: &[u8]) -> bool {
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(bytes) else {
        return false;
    };
    let Ok(packet) = serde_json::from_value::<Packet>(value.clone()) else {
        return false;
    };
    // The browser renders the original packet. Reject missing nullable fields,
    // extra keys and alternative enum encodings that Serde would normalize.
    packet.valid() && serde_json::to_value(packet).is_ok_and(|normalized| normalized == value)
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_snapshot() -> u32 {
    wasm::write_output(wasm::INPUT.with_borrow(|bytes| accepts(bytes)))
}

#[cfg(test)]
mod tests {
    use super::{super::Rally, accepts};
    use serde_json::json;

    #[test]
    fn wire_data_requires_the_exact_public_and_private_fields() {
        let frame = Rally::new(2, false, 31, 1, false).unwrap().frame();
        let mut game = serde_json::to_value(&frame.seats[1]).unwrap();
        game["board"] = json!(frame.board);
        game["id"] = json!("0123456789abcdef0123456789abcdef");
        game["votes"] = json!([]);
        let input =
            json!({"seat":1,"bots":[false,false],"teams":false,"extension":false,"game":game});
        assert!(accepts(&serde_json::to_vec(&input).unwrap()));
        let mut packet = input.clone();
        packet["game"]["board"]
            .as_object_mut()
            .unwrap()
            .remove("discard");
        assert!(!accepts(&serde_json::to_vec(&packet).unwrap()));
        let mut packet = input.clone();
        packet["game"]["hand"][0] = json!({"go":null});
        assert!(!accepts(&serde_json::to_vec(&packet).unwrap()));
        let mut packet = input;
        packet["game"]["board"]["sides"][0]["distances"] = json!(["km100"]);
        assert!(!accepts(&serde_json::to_vec(&packet).unwrap()));
    }
}
