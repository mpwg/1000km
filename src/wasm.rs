// SPDX-License-Identifier: AGPL-3.0-or-later

use std::cell::RefCell;

// One synchronous caller per Wasm instance. Both slices are owned by Rust.
// The caller writes only the requested bytes before evaluate and copies the
// output immediately. No caller-supplied pointer or capacity is trusted.
thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_input(len: u32) -> *mut u8 {
    INPUT.with_borrow_mut(|bytes| {
        bytes.resize(len.min(65_536) as usize, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_evaluate() -> u32 {
    let frame = INPUT.with_borrow(|bytes| super::replay(bytes));
    OUTPUT.with_borrow_mut(|bytes| {
        bytes.clear();
        if serde_json::to_writer(&mut *bytes, &frame).is_err() {
            return 0;
        }
        bytes.len() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn rally_output() -> *const u8 {
    OUTPUT.with_borrow(|bytes| bytes.as_ptr())
}
