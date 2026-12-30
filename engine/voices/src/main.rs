//! dimts-voices sound.f32 : its embedding, for checking against the training code (train/export.py).
fn main() {
    let b = std::fs::read(std::env::args().nth(1).expect("a file of 32-bit floats, 16 kHz")).expect("readable");
    let x: Vec<f32> = b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
    let e = dimts_voices::Voices::new().embed(&x).expect("long enough");
    println!("{}", e.iter().map(|v| v.to_string()).collect::<Vec<_>>().join(" "));
}
