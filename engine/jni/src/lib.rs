//! JNI for `et.dimts.app.Engine`. Goes through tinyasr's C API, so the app gets the very JSON the web version gets.
//! Handles are pointers; Engine.kt owns them, uses each from one thread at a time and frees it once.
use core::ffi::{CStr, c_char, c_void};
use jni::JNIEnv;
use jni::objects::{JObject, JShortArray, JString};
use jni::sys::{jint, jlong, jstring};
use std::ffi::CString;

use tinyasr as _; // the C API's symbols come from this crate

type P = *mut c_void;
unsafe extern "C" {
    fn tinyasr_load_file(asr: *const c_char, vad: *const c_char, err: *mut c_char, n: usize) -> P;
    fn tinyasr_set_para_file(m: P, para: *const c_char, err: *mut c_char, n: usize) -> i32;
    fn tinyasr_set_threads(m: P, n: u32);
    fn tinyasr_free(m: P);
    fn tinyasr_session_new(m: P, lang: *const c_char, clock: Option<extern "C" fn() -> f64>, beam: u32, low: i32, err: *mut c_char, n: usize) -> P;
    fn tinyasr_session_push(s: P, pcm: *const f32, n: usize) -> *const c_char;
    fn tinyasr_session_finish(s: P) -> *const c_char;
    fn tinyasr_session_set_context(s: P, title: *const c_char, d: *const c_char, c: *const c_char, score: f32);
    fn tinyasr_session_free(s: P);
    fn tinyasr_file_new(m: P, lang: *const c_char, beam: u32, err: *mut c_char, n: usize) -> P;
    fn tinyasr_file_set_context(f: P, title: *const c_char, d: *const c_char, c: *const c_char, score: f32);
    fn tinyasr_file_set_song(f: P, on: i32);
    fn tinyasr_file_push(f: P, pcm: *const f32, n: usize);
    fn tinyasr_file_finish(f: P);
    fn tinyasr_file_next(f: P) -> *const c_char;
    fn tinyasr_file_free(f: P);
}

extern "C" fn clock() -> f64 {
    static T: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    T.get_or_init(std::time::Instant::now).elapsed().as_secs_f64()
}
fn cstr(env: &mut JNIEnv, s: &JString) -> CString {
    let s: String = env.get_string(s).map(Into::into).unwrap_or_default();
    CString::new(s.replace('\0', "")).unwrap_or_default()
}
/// Runs `f` with an error buffer; a null result becomes a Java exception with the reason.
fn made(env: &mut JNIEnv, f: impl FnOnce(*mut c_char, usize) -> P) -> jlong {
    let mut err = [0u8; 512];
    let p = f(err.as_mut_ptr().cast(), err.len());
    if p.is_null() {
        let why = CStr::from_bytes_until_nul(&err).map(|c| c.to_string_lossy().into_owned()).unwrap_or_default();
        let _ = env.throw_new("java/lang/IllegalStateException", why);
    }
    p as jlong
}
fn samples(env: &JNIEnv, pcm: &JShortArray, n: jint) -> Vec<f32> {
    let mut v = vec![0i16; n.max(0) as usize];
    if env.get_short_array_region(pcm, 0, &mut v).is_err() {
        return Vec::new();
    }
    v.into_iter().map(|x| x as f32 / 32768.0).collect()
}
fn out(env: &mut JNIEnv, s: &str) -> jstring {
    env.new_string(s).map(|s| s.into_raw()).unwrap_or(core::ptr::null_mut())
}
/// # Safety: p is null or a string owned by the engine, valid until its next call.
unsafe fn json(p: *const c_char) -> String {
    if p.is_null() { "[]".into() } else { unsafe { CStr::from_ptr(p) }.to_string_lossy().into_owned() }
}
/// All pieces ready, as one JSON array of words.
unsafe fn drain(f: P) -> String {
    let mut all = String::from("[");
    loop {
        let p = unsafe { tinyasr_file_next(f) };
        if p.is_null() {
            break;
        }
        let s = unsafe { json(p) };
        let inner = &s[1..s.len() - 1];
        if !inner.is_empty() {
            if all.len() > 1 {
                all.push(',');
            }
            all.push_str(inner);
        }
    }
    all.push(']');
    all
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_load(mut env: JNIEnv, _: JObject, asr: JString, vad: JString, para: JString, threads: jint) -> jlong {
    let (a, v, p) = (cstr(&mut env, &asr), cstr(&mut env, &vad), cstr(&mut env, &para));
    made(&mut env, |e, n| unsafe {
        let m = tinyasr_load_file(a.as_ptr(), v.as_ptr(), e, n);
        if !m.is_null() {
            tinyasr_set_threads(m, threads.max(1) as u32);
            tinyasr_set_para_file(m, p.as_ptr(), e, n); // text without paragraphs is still text
        }
        m
    })
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_free(_: JNIEnv, _: JObject, m: jlong) {
    unsafe { tinyasr_free(m as P) }
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_liveNew(mut env: JNIEnv, _: JObject, m: jlong, lang: JString, words: JString, low: jint) -> jlong {
    let (l, w) = (cstr(&mut env, &lang), cstr(&mut env, &words));
    let biased = !w.is_empty(); // needs the wider beam, which also makes fewer mistakes: only an older phone goes without
    made(&mut env, |e, n| unsafe {
        let s = tinyasr_session_new(m as P, l.as_ptr(), Some(clock), if biased || low == 0 { 4 } else { 1 }, low, e, n);
        if biased {
            tinyasr_session_set_context(s, w.as_ptr(), core::ptr::null(), core::ptr::null(), 0.0);
        }
        s
    })
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_livePush(mut env: JNIEnv, _: JObject, s: jlong, pcm: JShortArray, n: jint) -> jstring {
    let x = samples(&env, &pcm, n);
    let r = unsafe { json(tinyasr_session_push(s as P, x.as_ptr(), x.len())) };
    out(&mut env, &r)
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_liveFinish(mut env: JNIEnv, _: JObject, s: jlong) -> jstring {
    let r = unsafe {
        let r = json(tinyasr_session_finish(s as P));
        tinyasr_session_free(s as P);
        r
    };
    out(&mut env, &r)
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_fileNew(mut env: JNIEnv, _: JObject, m: jlong, lang: JString, words: JString, song: jint) -> jlong {
    let (l, w) = (cstr(&mut env, &lang), cstr(&mut env, &words));
    let biased = !w.is_empty();
    made(&mut env, |e, n| unsafe {
        let f = tinyasr_file_new(m as P, l.as_ptr(), 4, e, n);
        tinyasr_file_set_song(f, song);
        if biased {
            tinyasr_file_set_context(f, w.as_ptr(), core::ptr::null(), core::ptr::null(), 0.0);
        }
        f
    })
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_filePush(mut env: JNIEnv, _: JObject, f: jlong, pcm: JShortArray, n: jint) -> jstring {
    let x = samples(&env, &pcm, n);
    let r = unsafe {
        tinyasr_file_push(f as P, x.as_ptr(), x.len());
        drain(f as P)
    };
    out(&mut env, &r)
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_fileFinish(mut env: JNIEnv, _: JObject, f: jlong) -> jstring {
    let r = unsafe {
        tinyasr_file_finish(f as P);
        drain(f as P)
    };
    out(&mut env, &r)
}
#[unsafe(no_mangle)]
pub extern "system" fn Java_et_dimts_app_Engine_fileFree(_: JNIEnv, _: JObject, f: jlong) {
    unsafe { tinyasr_file_free(f as P) }
}
