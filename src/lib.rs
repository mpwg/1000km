// SPDX-License-Identifier: AGPL-3.0-or-later

mod cards;
#[cfg(any(test, target_arch = "wasm32"))]
mod matches;
mod scoring;
#[cfg(any(test, target_arch = "wasm32"))]
mod snapshots;
#[cfg(test)]
mod tests;
#[cfg(any(test, target_arch = "wasm32"))]
mod wasm;

use cards::{Card, Deck};
use serde::{Deserialize, Serialize};

type Seat = usize;
type Side = usize;
const HAND_SIZE: usize = 6;

#[derive(Clone, Copy, Debug, PartialEq, Default, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Status {
    #[default]
    Start,
    Ready,
    Repaired,
    Stop,
    Flat,
    Motor,
    Empty,
    Limit,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Route {
    Drive,
    Attack,
    Aid,
    Trump,
    Discard,
    Blitz,
    Yield,
    Extend,
    Finish,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
struct Choice {
    route: Route,
    slot: Option<usize>,
    target: Option<Side>,
    delta: u16,
}

impl Choice {
    fn new(route: Route, slot: Option<usize>) -> Self {
        Self {
            route,
            slot,
            target: None,
            delta: 0,
        }
    }
}

#[derive(Clone, Copy, Deserialize, Serialize)]
struct Event {
    actor: Seat,
    card: Option<Card>,
    route: Route,
    target: Option<Side>,
    delta: u16,
}

#[derive(Clone, Copy, Default, Deserialize, Serialize)]
struct Bonus {
    victory: u16,
    trumps: u16,
    set: u16,
    blitz: u16,
    careful: u16,
    shutout: u16,
    extension: u16,
}

#[derive(Clone, Default, Deserialize, Serialize)]
struct Car {
    km: u16,
    status: Status,
    distances: Vec<Card>,
    trumps: Vec<Card>,
    blitz: Vec<Card>,
    bonus: Bonus,
    score: u16,
    rank: usize,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Board {
    actor: Option<Seat>,
    reaction: Option<Seat>,
    revision: usize,
    sides: Vec<Car>,
    events: Vec<Event>,
    goal: u16,
    remaining: usize,
    discard: Option<Card>,
    extending: bool,
    extended_by: Option<Side>,
    winner: Option<Side>,
}

#[derive(Deserialize, Serialize)]
struct Private {
    hand: Vec<Card>,
    options: Vec<Choice>,
    preferred: Option<usize>,
}

#[derive(Serialize)]
pub struct Frame {
    board: Board,
    seats: Vec<Private>,
    bot: Option<usize>,
}

#[derive(Clone, Copy)]
enum Phase {
    Drive(Seat),
    React {
        attacker: Seat,
        responder: Seat,
        hazard: Card,
    },
    Extend(Seat),
    Finished(Option<Side>),
}

impl Phase {
    fn actor(self) -> Option<Seat> {
        match self {
            Self::Drive(seat) | Self::Extend(seat) => Some(seat),
            Self::React { responder, .. } => Some(responder),
            Self::Finished(_) => None,
        }
    }
}

#[derive(Clone, Copy)]
enum Course {
    Solo,
    Optional,
    Teams,
    Extended(Side),
}

impl Course {
    fn goal(self) -> u16 {
        match self {
            Self::Teams | Self::Extended(_) => 1000,
            Self::Solo | Self::Optional => 700,
        }
    }
}

struct Rally {
    phase: Phase,
    course: Course,
    sides: Vec<Car>,
    hands: Vec<Vec<Card>>,
    deck: Deck,
    events: Vec<Event>,
}

impl Rally {
    fn new(count: usize, teams: bool, seed: u32, start: Seat, extension: bool) -> Option<Self> {
        if !(2..=4).contains(&count) || start >= count {
            return None;
        }
        let course = match (teams, extension) {
            (true, false) if count == 4 => Course::Teams,
            (true, _) => return None,
            (false, true) => Course::Optional,
            (false, false) => Course::Solo,
        };
        let mut r = Self {
            phase: Phase::Drive(start),
            course,
            sides: vec![Car::default(); if teams { 2 } else { count }],
            hands: vec![Vec::new(); count],
            deck: Deck::new(seed),
            events: vec![],
        };
        for _ in 0..HAND_SIZE {
            for i in 0..count {
                r.draw((start + i) % count);
            }
        }
        r.draw(start);
        Some(r)
    }

    fn draw(&mut self, seat: Seat) {
        if let Some(card) = self.deck.pile.pop() {
            self.hands[seat].push(card);
        }
    }

    fn options(&self, actor: Seat) -> Vec<Choice> {
        if self.phase.actor() != Some(actor) {
            return vec![];
        }
        let side = actor % self.sides.len();
        let car = &self.sides[side];
        let mut choices = vec![];
        if matches!(self.phase, Phase::Extend(_)) {
            return vec![
                Choice::new(Route::Finish, None),
                Choice::new(Route::Extend, None),
            ];
        }
        if let Phase::React { hazard, .. } = self.phase {
            choices.push(Choice::new(Route::Yield, None));
            let trump = hazard.hazard().and_then(Status::trump);
            for (i, &card) in self.hands[actor].iter().enumerate() {
                if Some(card) == trump {
                    choices.push(Choice::new(Route::Blitz, Some(i)));
                }
            }
            return choices;
        }
        for (i, &card) in self.hands[actor].iter().enumerate() {
            if let Some(km) = card.distance() {
                if car.can_drive(card, km) {
                    choices.push(Choice {
                        delta: km,
                        ..Choice::new(Route::Drive, Some(i))
                    });
                }
            } else if card.is_trump() {
                choices.push(Choice::new(Route::Trump, Some(i)));
            } else if let Some(hazard) = card.hazard() {
                for (id, other) in self.sides.iter().enumerate() {
                    if id != side
                        && other.status == Status::Ready
                        && !hazard
                            .trump()
                            .is_some_and(|trump| other.trumps.contains(&trump))
                    {
                        choices.push(Choice {
                            target: Some(id),
                            ..Choice::new(Route::Attack, Some(i))
                        });
                    }
                }
            } else if car.aid(card).is_some() {
                choices.push(Choice::new(Route::Aid, Some(i)));
            }
        }
        if choices.is_empty() {
            choices.extend(
                (0..self.hands[actor].len()).map(|slot| Choice::new(Route::Discard, Some(slot))),
            );
        }
        choices
    }

    fn start_turn(&mut self, first: Seat) {
        for offset in 0..self.hands.len() {
            let seat = (first + offset) % self.hands.len();
            self.draw(seat);
            if !self.hands[seat].is_empty() {
                self.phase = Phase::Drive(seat);
                return;
            }
        }
        self.phase = Phase::Finished(None);
    }

    fn responder(&self, attacker: Seat, target: Side) -> Seat {
        let sides = self.sides.len();
        let offset = (sides + target - attacker % sides) % sides;
        let first = (attacker + offset) % self.hands.len();
        let partner = (first + sides) % self.hands.len();
        // After the last draw, skip empty hands as on a normal turn. A side
        // with no cards still confirms the attack through its first seat.
        if self.deck.pile.is_empty()
            && self.hands[first].is_empty()
            && !self.hands[partner].is_empty()
        {
            partner
        } else {
            first
        }
    }

    fn apply(&mut self, actor: Seat, index: usize) -> bool {
        let Some(&choice) = self.options(actor).get(index) else {
            return false;
        };
        let card = choice.slot.map(|i| self.hands[actor].remove(i));
        self.events.push(Event {
            actor,
            card,
            route: choice.route,
            target: choice.target,
            delta: choice.delta,
        });
        let side = actor % self.sides.len();
        if let Phase::React {
            attacker, hazard, ..
        } = self.phase
        {
            if let Some(trump) = card {
                let car = &mut self.sides[side];
                car.add_trump(trump);
                car.blitz.push(trump);
                self.deck.discard = Some(hazard);
                self.draw(actor);
                self.start_turn(actor);
            } else {
                self.sides[side].status = hazard.hazard().unwrap();
                self.start_turn(attacker + 1);
            }
            return true;
        }
        let car = &mut self.sides[side];
        match choice.route {
            Route::Attack => {
                let target = choice.target.unwrap();
                self.phase = Phase::React {
                    attacker: actor,
                    responder: self.responder(actor, target),
                    hazard: card.unwrap(),
                };
                return true;
            }
            Route::Discard => self.deck.discard = card,
            Route::Drive => {
                car.distances.push(card.unwrap());
                car.km += choice.delta;
                if car.km >= self.course.goal() {
                    self.phase = if matches!(self.course, Course::Optional) {
                        Phase::Extend(actor)
                    } else {
                        Phase::Finished(Some(side))
                    };
                    return true;
                }
            }
            Route::Aid => car.status = car.aid(card.unwrap()).unwrap(),
            Route::Trump => car.add_trump(card.unwrap()),
            Route::Finish => {
                self.phase = Phase::Finished(Some(side));
                return true;
            }
            Route::Extend => self.course = Course::Extended(side),
            Route::Yield | Route::Blitz => unreachable!(),
        }
        self.start_turn(actor + 1);
        true
    }

    fn frame(&self) -> Frame {
        let board = Board {
            actor: self.phase.actor(),
            revision: self.events.len(),
            sides: self.standings(),
            reaction: if let Phase::React { attacker, .. } = self.phase {
                Some(attacker)
            } else {
                None
            },
            events: self.events.iter().rev().take(6).copied().collect(),
            goal: self.course.goal(),
            remaining: self.deck.pile.len(),
            discard: self.deck.discard,
            extending: matches!(self.phase, Phase::Extend(_)),
            extended_by: if let Course::Extended(side) = self.course {
                Some(side)
            } else {
                None
            },
            winner: if let Phase::Finished(winner) = self.phase {
                winner
            } else {
                None
            },
        };
        let mut seats: Vec<_> = self
            .hands
            .iter()
            .enumerate()
            .map(|(i, hand)| Private {
                hand: hand.clone(),
                options: self.options(i),
                preferred: None,
            })
            .collect();
        let bot = board.actor.and_then(|actor| {
            let seat = &mut seats[actor];
            seat.preferred = decide(&board, seat, actor);
            seat.preferred
        });
        Frame { board, seats, bot }
    }
}

// A bot only sees its own hand and public standings, just like a human seat.
fn decide(board: &Board, me: &Private, actor: Seat) -> Option<usize> {
    let car = &board.sides[actor % board.sides.len()];
    me.options
        .iter()
        .enumerate()
        .max_by_key(|(_, choice)| {
            let card = choice.slot.map(|i| me.hand[i]);
            match choice.route {
                Route::Blitz | Route::Finish => 1000,
                Route::Yield | Route::Extend => 0,
                Route::Drive if car.km + choice.delta >= board.goal => {
                    let keep_bonus = choice.delta < 200 && !car.distances.contains(&Card::Km200);
                    1000 + choice.delta
                        + if keep_bonus {
                            scoring::POINTS.win_careful
                        } else {
                            0
                        }
                }
                Route::Drive => choice.delta + 100,
                Route::Trump if card == Some(Card::Priority) || card == car.status.trump() => 500,
                Route::Trump => 225,
                Route::Aid => 320,
                Route::Attack => {
                    let other = &board.sides[choice.target.unwrap()];
                    let threat = other.km + 200 >= board.goal;
                    let base = if threat { 350 } else { 120 };
                    base + other.km / 8 + if card == Some(Card::Limit) { 0 } else { 25 }
                }
                Route::Discard => match card.unwrap() {
                    Card::Go => 0,
                    card if card.distance().is_some() => 225 - card.distance().unwrap(),
                    card if me.hand.iter().filter(|&&c| c == card).count() > 1 => 400,
                    _ => 210,
                },
            }
        })
        .map(|(i, _)| i)
}

#[derive(Deserialize, Serialize)]
struct Record {
    count: usize,
    teams: bool,
    seed: u32,
    start: Seat,
    #[serde(default)]
    extension: bool,
    moves: Vec<(Seat, usize)>,
}

impl Record {
    /// Rebuild from confirmed inputs. Never deserialize a caller-supplied board.
    fn replay_rally(&self) -> Option<Rally> {
        let mut rally = Rally::new(
            self.count,
            self.teams,
            self.seed,
            self.start,
            self.extension,
        )?;
        for &(actor, choice) in &self.moves {
            if !rally.apply(actor, choice) {
                return None;
            }
        }
        Some(rally)
    }
}

pub fn replay(json: &[u8]) -> Option<Frame> {
    let record: Record = serde_json::from_slice(json).ok()?;
    Some(record.replay_rally()?.frame())
}
