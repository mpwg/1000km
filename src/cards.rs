// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{Car, Status};
use serde::Serialize;

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub(super) enum Card {
    Km25,
    Km50,
    Km75,
    Km100,
    Km200,
    Flat,
    Motor,
    Empty,
    Stop,
    Limit,
    Go,
    Repair,
    Unlimit,
    Tire,
    Spare,
    Priority,
    Garage,
    Service,
    Station,
}

pub(super) struct Deck {
    pub pile: Vec<Card>,
    pub discard: Option<Card>,
}

impl Deck {
    pub fn new(seed: u32) -> Self {
        use Card::*;
        let counts = [
            (Km25, 12),
            (Km50, 11),
            (Km75, 11),
            (Km100, 12),
            (Km200, 4),
            (Flat, 3),
            (Motor, 3),
            (Empty, 3),
            (Stop, 5),
            (Limit, 4),
            (Go, 14),
            (Repair, 6),
            (Unlimit, 6),
            (Tire, 6),
            (Spare, 6),
            (Priority, 1),
            (Garage, 1),
            (Service, 1),
            (Station, 1),
        ];
        let mut pile: Vec<_> = counts
            .into_iter()
            .flat_map(|(card, n)| std::iter::repeat_n(card, n))
            .collect();
        let mut state = seed.max(1);
        for i in (1..pile.len()).rev() {
            state ^= state << 13;
            state ^= state >> 17;
            state ^= state << 5;
            pile.swap(i, state as usize % (i + 1));
        }
        Self {
            pile,
            discard: None,
        }
    }
}

impl Card {
    pub fn hazard(self) -> Option<Status> {
        match self {
            Self::Flat => Some(Status::Flat),
            Self::Motor => Some(Status::Motor),
            Self::Empty => Some(Status::Empty),
            Self::Stop => Some(Status::Stop),
            Self::Limit => Some(Status::Limit),
            _ => None,
        }
    }

    pub fn distance(self) -> Option<u16> {
        match self {
            Self::Km25 => Some(25),
            Self::Km50 => Some(50),
            Self::Km75 => Some(75),
            Self::Km100 => Some(100),
            Self::Km200 => Some(200),
            _ => None,
        }
    }

    pub fn is_trump(self) -> bool {
        matches!(
            self,
            Self::Priority | Self::Garage | Self::Service | Self::Station
        )
    }
}

impl Status {
    pub fn trump(self) -> Option<Card> {
        match self {
            Self::Flat => Some(Card::Service),
            Self::Motor => Some(Card::Garage),
            Self::Empty => Some(Card::Station),
            Self::Stop | Self::Limit | Self::Start | Self::Repaired => Some(Card::Priority),
            Self::Ready => None,
        }
    }
}

impl Car {
    pub fn can_drive(&self, card: Card, km: u16) -> bool {
        if card == Card::Km200 && self.distances.iter().filter(|&&c| c == Card::Km200).count() >= 2
        {
            return false;
        }
        self.status == Status::Ready || (self.status == Status::Limit && km <= 50)
    }

    pub fn aid(&self, card: Card) -> Option<Status> {
        match (self.status, card) {
            (Status::Start | Status::Stop | Status::Repaired, Card::Go)
            | (Status::Limit, Card::Unlimit) => Some(Status::Ready),
            (Status::Flat, Card::Tire)
            | (Status::Motor, Card::Repair)
            | (Status::Empty, Card::Spare) => Some(if self.trumps.contains(&Card::Priority) {
                Status::Ready
            } else {
                Status::Repaired
            }),
            _ => None,
        }
    }

    pub fn add_trump(&mut self, card: Card) {
        self.trumps.push(card);
        if self.status.trump() == Some(card) {
            self.status = Status::Ready;
        }
    }
}
