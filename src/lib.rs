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
    Spare,
    Empty,
    Station,
}

impl Card {
    fn km(self) -> u16 {
        match self {
            Self::Boost => 150,
            Self::Eco => 100,
            Self::Station => 50,
            Self::Empty | Self::Spare => 75,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
enum Battery {
    Ready,
    Detour,
    Empty,
    Station,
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
            discards: [
                Card::Boost,
                Card::Eco,
                Card::Eco,
                Card::Empty,
                Card::Spare,
                Card::Boost,
                Card::Empty,
                Card::Eco,
                Card::Spare,
                Card::Boost,
                Card::Empty,
                Card::Eco,
                Card::Spare,
                Card::Boost,
                Card::Eco,
                Card::Station,
            ]
            .repeat(4),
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
    Drain,
    Yield,
    Swap,
    Install,
    Charge,
}

#[derive(Clone, Copy, Serialize)]
struct Choice {
    route: Route,
    slot: Option<usize>,
    target: Option<Side>,
    delta: i16,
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
    battery: Battery,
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
            battery: Battery::Ready,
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
        let reacting = matches!(self.phase, Phase::React { .. });
        if reacting {
            choices.push(Choice {
                route: Route::Yield,
                slot: None,
                target: None,
                delta: 0,
            });
        }
        for (i, &card) in self.hands[actor].iter().enumerate() {
            let km = card.km();
            let fast = Choice {
                route: Route::Fast,
                slot: Some(i),
                target: None,
                delta: km.min(GOAL - car.km) as i16,
            };
            if reacting {
                let route = match card {
                    Card::Spare => Route::Swap,
                    Card::Station => Route::Install,
                    _ => continue,
                };
                choices.push(Choice {
                    route,
                    delta: 0,
                    ..fast
                });
                continue;
            }
            if car.battery == Battery::Empty {
                choices.push(match card {
                    Card::Spare => Choice {
                        route: Route::Swap,
                        ..fast
                    },
                    Card::Station => Choice {
                        route: Route::Install,
                        ..fast
                    },
                    _ => Choice {
                        route: Route::Charge,
                        delta: 0,
                        ..fast
                    },
                });
                continue;
            }
            choices.push(fast);
            if car.battery != Battery::Station && card != Card::Station {
                choices.push(Choice {
                    route: Route::Safe,
                    delta: (km - 25).min(GOAL - car.km) as i16,
                    ..fast
                });
            }
            if card == Card::Empty && car.km + km < GOAL {
                for (id, other) in self.sides.iter().enumerate() {
                    if id != side && other.battery == Battery::Ready && other.km > 0 {
                        choices.push(Choice {
                            route: Route::Drain,
                            target: Some(id),
                            ..fast
                        });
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
        car.battery = match choice.route {
            Route::Yield => Battery::Empty,
            Route::Safe => Battery::Detour,
            _ if car.battery == Battery::Station || card == Some(Card::Station) => Battery::Station,
            _ => Battery::Ready,
        };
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
                value += match o.route {
                    Route::Install => 100,
                    Route::Swap => 80,
                    _ => 0,
                };
            } else {
                if let Some(i) = o.slot {
                    if me.hand[i] == Card::Station
                        && car.battery != Battery::Station
                        && car.km < 700
                    {
                        value += 70;
                    }
                    if o.route == Route::Charge {
                        value -= i32::from(me.hand[i].km()) / 10;
                    }
                }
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
