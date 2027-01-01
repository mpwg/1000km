// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{Bonus, Car, Card, Course, Phase, Rally};
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Points {
    per_km: u16,
    victory: u16,
    per_trump: u16,
    set: u16,
    per_blitz: u16,
    pub win_careful: u16,
    per_shutout: u16,
    extension: u16,
}

pub(super) const POINTS: Points = Points {
    per_km: 1,
    victory: 400,
    per_trump: 100,
    set: 300,
    // The rule text awards 200 in addition to the trump itself.
    per_blitz: 200,
    win_careful: 300,
    per_shutout: 500,
    extension: 200,
};

impl Bonus {
    fn total(self) -> u16 {
        self.victory
            + self.trumps
            + self.set
            + self.blitz
            + self.careful
            + self.shutout
            + self.extension
    }
}

impl Rally {
    // Recompute from the shared cars, never from the seat count or a client's score.
    pub(super) fn standings(&self) -> Vec<Car> {
        let mut sides = self.sides.clone();
        let unplaced = sides.iter().filter(|car| car.km == 0).count() as u16;
        for (id, car) in sides.iter_mut().enumerate() {
            let mut bonus = Bonus {
                trumps: POINTS.per_trump * car.trumps.len() as u16,
                set: if car.trumps.len() == 4 { POINTS.set } else { 0 },
                blitz: POINTS.per_blitz * car.blitz.len() as u16,
                ..Bonus::default()
            };
            if let Phase::Finished(winner) = self.phase {
                if winner == Some(id) {
                    bonus.victory = POINTS.victory;
                    bonus.shutout = POINTS.per_shutout * unplaced;
                    if !car.distances.contains(&Card::Km200) {
                        bonus.careful = POINTS.win_careful;
                    }
                }
                if let Course::Extended(caller) = self.course
                    && (winner == Some(id) || (winner.is_none() && caller != id))
                {
                    bonus.extension = POINTS.extension;
                }
            }
            car.bonus = bonus;
            car.score = car.km * POINTS.per_km + bonus.total();
        }
        for i in 0..sides.len() {
            sides[i].rank = 1 + sides
                .iter()
                .filter(|car| car.score > sides[i].score)
                .count();
        }
        sides
    }
}
