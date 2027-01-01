// SPDX-License-Identifier: AGPL-3.0-or-later

use serde::{Deserialize, Serialize};

#[cfg(test)]
mod tests;
#[cfg(target_arch = "wasm32")]
mod wasm;

const GOAL: u16 = 1000;
const GATES: [u16; 3] = [250, 500, 750];
type Seat = usize;
type Side = usize;

#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Card {
    Boost,
    Eco,
    Regen,
    Gravel,
}

impl Card {
    fn drive(self, battery: u8) -> (u16, u8) {
        match self {
            Self::Boost if battery > 0 => (150, battery - 1),
            Self::Eco => (100, battery),
            Self::Regen => (75, (battery + 1).min(3)),
            _ => (75, battery),
        }
    }
}

struct Deck {
    seed: u32,
    pile: Vec<Card>,
    discards: Vec<Card>,
}

impl Deck {
    fn new(seed: u32) -> Self {
        Self {
            seed: seed.max(1),
            pile: vec![],
            discards: [Card::Boost, Card::Eco, Card::Regen, Card::Gravel].repeat(16),
        }
    }

    fn draw(&mut self) -> Card {
        if self.pile.is_empty() {
            std::mem::swap(&mut self.pile, &mut self.discards);
            for i in (1..self.pile.len()).rev() {
                self.seed ^= self.seed << 13;
                self.seed ^= self.seed >> 17;
                self.seed ^= self.seed << 5;
                self.pile.swap(i, self.seed as usize % (i + 1));
            }
        }
        // A maximum of 20 of the 64 cards can be in hands.
        self.pile.pop().expect("nonempty deck")
    }
}

#[derive(Clone, Copy)]
enum Phase {
    Drive(Seat),
    React { attacker: Seat, responder: Seat },
    Finished,
}

impl Phase {
    fn actor(self) -> Option<Seat> {
        match self {
            Self::Drive(seat) => Some(seat),
            Self::React { responder, .. } => Some(responder),
            Self::Finished => None,
        }
    }
}

#[derive(Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Route {
    Fast,
    Safe,
    Dust,
    Yield,
    Divert,
    Brake,
}

#[derive(Clone, Copy, Serialize)]
struct Choice {
    route: Route,
    slot: Option<usize>,
    target: Option<Side>,
    delta: i16,
    charge: u8,
}

#[derive(Clone, Copy, Serialize)]
struct Event {
    actor: Seat,
    card: Option<Card>,
    route: Route,
    target: Option<Side>,
    delta: i16,
    gate: Option<u16>,
}

#[derive(Clone, Copy, Serialize)]
struct Car {
    km: u16,
    charge: u8,
    safe: bool,
    score: u16,
    rank: usize,
}

#[derive(Serialize)]
struct Board {
    actor: Option<Seat>,
    reaction: Option<Seat>,
    revision: usize,
    sides: Vec<Car>,
    gates: [Option<Side>; 3],
    events: Vec<Event>,
}

#[derive(Serialize)]
struct Private {
    hand: [Card; 5],
    options: Vec<Choice>,
}

#[derive(Serialize)]
pub struct Frame {
    board: Board,
    seats: Vec<Private>,
    bot: Option<usize>,
}

struct Rally {
    phase: Phase,
    sides: Vec<Car>,
    hands: Vec<[Card; 5]>,
    deck: Deck,
    gates: [Option<Side>; 3],
    events: Vec<Event>,
}

impl Rally {
    fn new(count: usize, teams: bool, seed: u32, start: Seat) -> Option<Self> {
        if !(2..=4).contains(&count) || (teams && count != 4) || start >= count {
            return None;
        }
        let mut deck = Deck::new(seed);
        let hands = (0..count)
            .map(|_| std::array::from_fn(|_| deck.draw()))
            .collect();
        let car = Car {
            km: 0,
            charge: 2,
            safe: false,
            score: 0,
            rank: 1,
        };
        Some(Self {
            phase: Phase::Drive(start),
            sides: vec![car; if teams { 2 } else { count }],
            hands,
            deck,
            gates: [None; 3],
            events: vec![],
        })
    }

    fn options(&self, actor: Seat) -> Vec<Choice> {
        if self.phase.actor() != Some(actor) {
            return vec![];
        }
        let side = actor % self.sides.len();
        let car = self.sides[side];
        let mut choices = Vec::new();
        if matches!(self.phase, Phase::React { .. }) {
            choices.push(Choice {
                route: Route::Yield,
                slot: None,
                target: None,
                delta: -75,
                charge: car.charge,
            });
            for (i, card) in self.hands[actor].iter().enumerate() {
                let (route, delta) = if *card == Card::Regen {
                    (Route::Brake, 0)
                } else {
                    (Route::Divert, -25)
                };
                choices.push(Choice {
                    route,
                    slot: Some(i),
                    target: None,
                    delta,
                    charge: car.charge,
                });
            }
        } else {
            for (i, card) in self.hands[actor].iter().enumerate() {
                let (km, charge) = card.drive(car.charge);
                let fast = Choice {
                    route: Route::Fast,
                    slot: Some(i),
                    target: None,
                    delta: km.min(GOAL - car.km) as i16,
                    charge,
                };
                choices.push(fast);
                choices.push(Choice {
                    route: Route::Safe,
                    delta: (km - 25).min(GOAL - car.km) as i16,
                    ..fast
                });
                if *card == Card::Gravel && car.km + km < GOAL {
                    for (id, other) in self.sides.iter().enumerate() {
                        if id != side && !other.safe && other.km >= 75 {
                            choices.push(Choice {
                                route: Route::Dust,
                                target: Some(id),
                                ..fast
                            });
                        }
                    }
                }
            }
        }
        choices
    }

    fn apply(&mut self, actor: Seat, index: usize) -> bool {
        let Some(&choice) = self.options(actor).get(index) else {
            return false;
        };
        let side = actor % self.sides.len();
        let card = choice.slot.map(|i| {
            let card = self.hands[actor][i];
            self.deck.discards.push(card);
            self.hands[actor][i] = self.deck.draw();
            card
        });
        let car = &mut self.sides[side];
        car.km = car.km.saturating_add_signed(choice.delta);
        car.safe = matches!(choice.route, Route::Safe | Route::Divert | Route::Brake);
        car.charge = choice.charge;
        let mut gate = None;
        for (owner, km) in self.gates.iter_mut().zip(GATES) {
            if owner.is_none() && car.km >= km {
                *owner = Some(side);
                gate = Some(km);
            }
        }
        self.events.push(Event {
            actor,
            card,
            route: choice.route,
            target: choice.target,
            delta: choice.delta,
            gate,
        });
        self.phase = if car.km == GOAL {
            Phase::Finished
        } else if let Some(target) = choice.target {
            let offset = (self.sides.len() + target - side) % self.sides.len();
            let responder = (actor + offset) % self.hands.len();
            Phase::React {
                attacker: actor,
                responder,
            }
        } else {
            let previous = match self.phase {
                Phase::React { attacker, .. } => attacker,
                _ => actor,
            };
            Phase::Drive((previous + 1) % self.hands.len())
        };
        true
    }

    fn frame(&self) -> Frame {
        let mut sides = self.sides.clone();
        for (id, car) in sides.iter_mut().enumerate() {
            car.score = car.km
                + 25 * self
                    .gates
                    .iter()
                    .filter(|&&owner| owner == Some(id))
                    .count() as u16;
        }
        for i in 0..sides.len() {
            let car = sides[i];
            sides[i].rank = 1 + sides
                .iter()
                .filter(|c| (c.score, c.km) > (car.score, car.km))
                .count();
        }
        let board = Board {
            actor: self.phase.actor(),
            reaction: if let Phase::React { attacker, .. } = self.phase {
                Some(attacker)
            } else {
                None
            },
            revision: self.events.len(),
            sides,
            gates: self.gates,
            events: self.events.iter().rev().take(6).copied().collect(),
        };
        let seats: Vec<_> = self
            .hands
            .iter()
            .enumerate()
            .map(|(i, &hand)| Private {
                hand,
                options: self.options(i),
            })
            .collect();
        let bot = board
            .actor
            .and_then(|actor| decide(&board, &seats[actor], actor));
        Frame { board, seats, bot }
    }
}

// Bots have no access to the deck, RNG or other hands.
fn decide(board: &Board, me: &Private, actor: Seat) -> Option<usize> {
    let car = board.sides[actor % board.sides.len()];
    me.options
        .iter()
        .enumerate()
        .max_by_key(|(_, o)| {
            let mut value = i32::from(o.delta);
            if car.km.saturating_add_signed(o.delta) == GOAL {
                return 1000;
            }
            if board.reaction.is_some() {
                if let Some(i) = o.slot {
                    value -= i32::from(me.hand[i].drive(car.charge).0) / 5;
                }
            } else {
                value += i32::from(o.charge) * 22;
                if let Some(id) = o.target {
                    value += if board.sides[id].rank == 1 { 56 } else { 18 };
                }
                if o.route == Route::Safe && car.rank == 1 && board.sides.len() >= 3 {
                    value += 26;
                }
                if GATES.iter().zip(board.gates).any(|(&km, owner)| {
                    owner.is_none() && car.km.saturating_add_signed(o.delta) >= km
                }) {
                    value += 25;
                }
            }
            value
        })
        .map(|(i, _)| i)
}

#[derive(Deserialize)]
struct Record {
    count: usize,
    teams: bool,
    seed: u32,
    start: Seat,
    moves: Vec<(Seat, usize)>,
}

/// Rebuild from confirmed inputs. Never deserialize a caller-supplied board.
pub fn replay(json: &[u8]) -> Option<Frame> {
    let record: Record = serde_json::from_slice(json).ok()?;
    let mut rally = Rally::new(record.count, record.teams, record.seed, record.start)?;
    for (actor, choice) in record.moves {
        if !rally.apply(actor, choice) {
            return None;
        }
    }
    Some(rally.frame())
}
