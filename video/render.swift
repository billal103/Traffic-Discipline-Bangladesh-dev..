// Renders the TRAFFIX how-to-report video (1920x1080, 30fps).
//   swiftc -O video/render.swift -o /tmp/render
//   render <en|bn> <timing.json> <narration.m4a> <out.mp4> [still-seconds out.png]
// timing.json = {"cues":[10 scene starts],"end":seconds}
import AVFoundation
import AppKit

let args = CommandLine.arguments
let bn = args[1] == "bn"
struct Timing: Decodable { let cues: [Double]; let end: Double }
let timing = try! JSONDecoder().decode(Timing.self, from: Data(contentsOf: URL(fileURLWithPath: args[2])))
let W = 1920.0, H = 1080.0, FPS = 30.0
let total = timing.end + 1.5

func rgb(_ h: Int, _ a: Double = 1) -> NSColor {
  NSColor(srgbRed: Double((h >> 16) & 255) / 255, green: Double((h >> 8) & 255) / 255, blue: Double(h & 255) / 255, alpha: a)
}
let paper = 0xF5F3EE, ink = 0x0F141B, red = 0xC0262B, green = 0x137A4B, amber = 0xF5A524, muted = 0x5C6470, line = 0xE2DED5, white = 0xFFFFFF, soft = 0xEDEAE3

struct Copy { let step: String; let title: String; let detail: String; let caption: String }
let en: [Copy] = [
  .init(step: "", title: "Safer roads begin with all of us", detail: "Report a traffic violation in under two minutes", caption: "With TRAFFIX, anyone can report a violation."),
  .init(step: "STEP 1", title: "Choose how to report", detail: "Anonymously, or signed in to follow your reports", caption: "Report anonymously, or sign in to follow your reports."),
  .init(step: "STEP 2", title: "Pick the violation", detail: "Choose what you saw on the road", caption: "Choose the violation you saw."),
  .init(step: "STEP 3", title: "Add evidence", detail: "A photo or a short video", caption: "Add a photo or a short video as evidence."),
  .init(step: "STEP 4", title: "Confirm the location", detail: "Check the pin on the map", caption: "Confirm the location on the map."),
  .init(step: "STEP 5", title: "Check the vehicle number", detail: "It can be read from your photo", caption: "Check the vehicle number. It can be read from your photo."),
  .init(step: "STEP 6", title: "Say what happened", detail: "Speak or type, in Bangla or English", caption: "Say what happened, in Bangla or English."),
  .init(step: "STEP 7", title: "Review and submit", detail: "Keep your tracking code", caption: "Review, submit, and keep your tracking code."),
  .init(step: "AFTER YOU SUBMIT", title: "Straight to the nearest traffic zone", detail: "Not picked up in 2 minutes? Assigned automatically.", caption: "If no officer picks it up within two minutes, it is assigned automatically."),
  .init(step: "", title: "Safer, more disciplined roads", detail: "Together, one report at a time", caption: "Together, let us make our roads safer."),
]
let bangla: [Copy] = [
  .init(step: "", title: "নিরাপদ সড়ক শুরু হোক আমাদের হাতে", detail: "দুই মিনিটের মধ্যে ট্রাফিক আইন ভাঙার রিপোর্ট করুন", caption: "ট্রাফিক্স দিয়ে যে কেউ রিপোর্ট করতে পারেন।"),
  .init(step: "ধাপ ১", title: "কীভাবে রিপোর্ট করবেন", detail: "নাম ছাড়া, অথবা অ্যাকাউন্টে ঢুকে", caption: "নাম ছাড়া রিপোর্ট করুন, অথবা অ্যাকাউন্টে ঢুকে অনুসরণ করুন।"),
  .init(step: "ধাপ ২", title: "আইন ভাঙার ধরন বাছুন", detail: "সড়কে কী দেখেছেন বেছে নিন", caption: "যে আইন ভাঙতে দেখেছেন, সেটি বেছে নিন।"),
  .init(step: "ধাপ ৩", title: "প্রমাণ দিন", detail: "একটি ছবি বা ছোট ভিডিও", caption: "প্রমাণ হিসেবে একটি ছবি বা ছোট ভিডিও দিন।"),
  .init(step: "ধাপ ৪", title: "জায়গা নিশ্চিত করুন", detail: "ম্যাপে পিন দেখে নিন", caption: "ম্যাপে ঘটনার জায়গা নিশ্চিত করুন।"),
  .init(step: "ধাপ ৫", title: "গাড়ির নম্বর মিলিয়ে নিন", detail: "ছবি থেকেই পড়ে নেওয়া যায়", caption: "গাড়ির নম্বর মিলিয়ে নিন। ছবি থেকেই এটি পড়া যায়।"),
  .init(step: "ধাপ ৬", title: "কী ঘটেছে বলুন", detail: "বাংলা বা ইংরেজিতে বলুন কিংবা লিখুন", caption: "কী ঘটেছে, বাংলা বা ইংরেজিতে বলুন।"),
  .init(step: "ধাপ ৭", title: "দেখে জমা দিন", detail: "ট্র্যাকিং কোডটি রেখে দিন", caption: "দেখে নিয়ে জমা দিন, আর ট্র্যাকিং কোড রেখে দিন।"),
  .init(step: "জমা দেওয়ার পর", title: "সোজা কাছের ট্রাফিক জোনে", detail: "২ মিনিটে কেউ না নিলে স্বয়ংক্রিয় বরাদ্দ", caption: "দুই মিনিটে কেউ না নিলে রিপোর্টটি স্বয়ংক্রিয়ভাবে বরাদ্দ হয়।"),
  .init(step: "", title: "নিরাপদ ও সুশৃঙ্খল সড়ক", detail: "সবাই মিলে, একটি একটি রিপোর্টে", caption: "আসুন, সবাই মিলে সড়ককে নিরাপদ করি।"),
]
let copy = bn ? bangla : en
func T(_ e: String, _ b: String) -> String { bn ? b : e }

// ── drawing helpers ──
func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
func ease(_ v: Double) -> Double { let x = clamp(v); return 1 - pow(1 - x, 3) }
func back(_ v: Double) -> Double { let x = clamp(v) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x }
var ctx: CGContext!
func alpha(_ a: Double, _ body: () -> Void) { ctx.saveGState(); ctx.setAlpha(a); ctx.beginTransparencyLayer(auxiliaryInfo: nil); body(); ctx.endTransparencyLayer(); ctx.restoreGState() }
func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double, _ c: NSColor) {
  c.setFill(); NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h), xRadius: r, yRadius: r).fill()
}
func stroke(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double, _ c: NSColor, _ lw: Double) {
  c.setStroke(); let p = NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h), xRadius: r, yRadius: r); p.lineWidth = lw; p.stroke()
}
func circle(_ x: Double, _ y: Double, _ r: Double, _ c: NSColor) { c.setFill(); NSBezierPath(ovalIn: NSRect(x: x - r, y: y - r, width: r * 2, height: r * 2)).fill() }
func ring(_ x: Double, _ y: Double, _ r: Double, _ c: NSColor, _ lw: Double) { c.setStroke(); let p = NSBezierPath(ovalIn: NSRect(x: x - r, y: y - r, width: r * 2, height: r * 2)); p.lineWidth = lw; p.stroke() }
func seg(_ a: CGPoint, _ b: CGPoint, _ c: NSColor, _ lw: Double, dash: [CGFloat] = []) {
  c.setStroke(); let p = NSBezierPath(); p.move(to: a); p.line(to: b); p.lineWidth = lw; p.lineCapStyle = .round
  if !dash.isEmpty { p.setLineDash(dash, count: dash.count, phase: 0) }; p.stroke()
}
func font(_ size: Double, _ bold: Bool) -> NSFont {
  if bn { return NSFont(name: bold ? "KohinoorBangla-Semibold" : "KohinoorBangla-Regular", size: size) ?? .systemFont(ofSize: size) }
  return .systemFont(ofSize: size, weight: bold ? .bold : .regular)
}
/// Draws text in a box, shrinking it until it fits `maxH`; returns the height used.
@discardableResult
func text(_ s: String, _ x: Double, _ y: Double, _ w: Double, _ size: Double, _ c: NSColor, bold: Bool = false, center: Bool = false, maxH: Double = 999) -> Double {
  var sz = size
  while true {
    let p = NSMutableParagraphStyle(); p.alignment = center ? .center : .left; p.lineSpacing = 2
    let a = NSAttributedString(string: s, attributes: [.font: font(sz, bold), .foregroundColor: c, .paragraphStyle: p])
    let h = a.boundingRect(with: NSSize(width: w, height: 2000), options: [.usesLineFragmentOrigin, .usesFontLeading]).height
    if h <= maxH || sz < 14 { a.draw(with: NSRect(x: x, y: y, width: w, height: h + 6), options: [.usesLineFragmentOrigin, .usesFontLeading]); return h }
    sz -= 2
  }
}
func logo(_ x: Double, _ y: Double, _ s: Double) {
  let k = s / 100
  rect(x + 4 * k, y + 4 * k, 92 * k, 92 * k, 22 * k, rgb(ink))
  func l(_ a: Double, _ b: Double, _ c: Double, _ d: Double, _ col: Int, _ w: Double) { seg(CGPoint(x: x + a * k, y: y + b * k), CGPoint(x: x + c * k, y: y + d * k), rgb(col), w * k) }
  l(27, 27, 73, 73, white, 13); l(38, 62, 62, 38, ink, 22); l(27, 73, 42, 58, 0xFF5A5F, 13); l(73, 27, 58, 42, 0x19B36B, 13); l(42, 58, 58, 42, amber, 13)
}
func bus(_ x: Double, _ y: Double, _ s: Double, _ body: Int) {
  rect(x, y, 220 * s, 110 * s, 20 * s, rgb(body))
  for i in 0..<4 { rect(x + (16 + Double(i) * 48) * s, y + 18 * s, 38 * s, 36 * s, 6 * s, rgb(0xDCEBFA)) }
  rect(x, y + 70 * s, 220 * s, 10 * s, 0, rgb(white, 0.7))
  for cx in [52.0, 170.0] { circle(x + cx * s, y + 112 * s, 22 * s, rgb(ink)); circle(x + cx * s, y + 112 * s, 9 * s, rgb(0xBFC5CD)) }
}
func check(_ x: Double, _ y: Double, _ s: Double, _ c: NSColor) {
  seg(CGPoint(x: x - 10 * s, y: y), CGPoint(x: x - 3 * s, y: y + 8 * s), c, 5 * s)
  seg(CGPoint(x: x - 3 * s, y: y + 8 * s), CGPoint(x: x + 12 * s, y: y - 8 * s), c, 5 * s)
}
func pin(_ x: Double, _ y: Double, _ s: Double) {
  let p = NSBezierPath(); p.move(to: CGPoint(x: x, y: y)); p.curve(to: CGPoint(x: x, y: y - 76 * s), controlPoint1: CGPoint(x: x - 60 * s, y: y - 52 * s), controlPoint2: CGPoint(x: x - 34 * s, y: y - 76 * s))
  p.curve(to: CGPoint(x: x, y: y), controlPoint1: CGPoint(x: x + 34 * s, y: y - 76 * s), controlPoint2: CGPoint(x: x + 60 * s, y: y - 52 * s)); rgb(red).setFill(); p.fill(); circle(x, y - 50 * s, 10 * s, rgb(white))
}
func tap(_ x: Double, _ y: Double, _ t: Double) {
  if t < 0 || t > 0.8 { return }
  ring(x, y, 14 + 56 * ease(t / 0.8), rgb(red, 1 - t / 0.8), 5); circle(x, y, 16, rgb(ink, 0.28 * (1 - t / 0.8)))
}
func button(_ label: String, _ x: Double, _ y: Double, _ w: Double, _ color: Int, _ press: Double) {
  let d = press > 0 && press < 0.25 ? 4.0 : 0
  rect(x + d, y + d, w - d * 2, 68 - d * 2, 18, rgb(color)); text(label, x, y + (bn ? 16 : 19), w, 25, rgb(white), bold: true, center: true)
}

// ── phone screens (inner area 440 x 850 at origin) ──
func screen(_ i: Int, _ t: Double) {
  logo(26, 26, 44); text("TRAFFIX", 80, 33, 200, 24, rgb(ink), bold: true)
  seg(CGPoint(x: 0, y: 90), CGPoint(x: 440, y: 90), rgb(line), 2)
  for d in 0..<7 { rect(26 + Double(d) * 57, 108, 46, 7, 3.5, rgb(d < i ? red : line)) }
  switch i {
  case 1:
    for (n, item) in [(T("Report Anonymously", "নাম ছাড়া রিপোর্ট"), T("No name or phone needed", "নাম বা ফোন লাগে না")), (T("Registered User", "নিবন্ধিত ব্যবহারকারী"), T("Follow all your reports", "নিজের সব রিপোর্ট দেখুন"))].enumerated() {
      let y = 160 + Double(n) * 240, on = n == 0 && t > 1.6
      alpha(ease((t - 0.2 - Double(n) * 0.25) / 0.5)) {
        rect(30, y, 380, 214, 24, rgb(white)); stroke(30, y, 380, 214, 24, rgb(on ? red : line), on ? 5 : 2)
        circle(92, y + 62, 34, rgb(on ? red : soft))
        if n == 0 { seg(CGPoint(x: 74, y: y + 80), CGPoint(x: 110, y: y + 44), rgb(on ? white : muted), 5); ring(92, y + 62, 14, rgb(on ? white : muted), 4) }
        else { circle(92, y + 52, 11, rgb(muted)); rect(74, y + 68, 36, 18, 9, rgb(muted)) }
        text(item.0, 56, y + 112, 330, 29, rgb(ink), bold: true, maxH: 46); text(item.1, 56, y + 160, 330, 22, rgb(muted), maxH: 40)
      }
    }
    tap(220, 270, t - 1.4)
  case 2:
    text(T("What did you see?", "কী দেখলেন?"), 30, 142, 380, 32, rgb(ink), bold: true)
    let list = [T("Signal violation", "সিগন্যাল অমান্য"), T("Wrong-side driving", "উল্টো পথে গাড়ি"), T("Illegal parking", "অবৈধ পার্কিং"), T("No helmet", "হেলমেট ছাড়া"), T("Reckless driving", "বেপরোয়া চালানো")]
    for (n, s) in list.enumerated() {
      let y = 214 + Double(n) * 100, on = n == 1 && t > 1.4
      alpha(ease((t - 0.1 - Double(n) * 0.12) / 0.4)) {
        rect(30, y, 380, 82, 18, rgb(white)); stroke(30, y, 380, 82, 18, rgb(on ? red : line), on ? 5 : 2)
        circle(72, y + 41, 17, rgb([amber, red, muted, green, ink][n], 0.85)); text(s, 108, y + (bn ? 22 : 26), 250, 25, rgb(ink), bold: on, maxH: 40)
        if on { circle(372, y + 41, 17, rgb(red)); check(372, y + 41, 0.9, rgb(white)) }
      }
    }
    tap(220, 355, t - 1.2)
  case 3:
    rect(30, 140, 380, 500, 26, rgb(0x1D2631))
    rect(30, 480, 380, 160, 0, rgb(0x2B3440)); for d in 0..<4 { rect(50 + Double(d) * 100, 556, 56, 9, 4, rgb(white, 0.55)) }
    bus(105 - 90 * (1 - ease(t / 1.2)), 390, 1.05, red)
    let f = 58.0, g = rgb(amber)
    for (cx, cy, dx, dy) in [(60.0, 175.0, 1.0, 1.0), (380.0, 175.0, -1.0, 1.0), (60.0, 605.0, 1.0, -1.0), (380.0, 605.0, -1.0, -1.0)] { seg(CGPoint(x: cx, y: cy), CGPoint(x: cx + dx * f, y: cy), g, 7); seg(CGPoint(x: cx, y: cy), CGPoint(x: cx, y: cy + dy * f), g, 7) }
    circle(220, 710, 46, rgb(white)); ring(220, 710, 46, rgb(ink), 5); circle(220, 710, 33, rgb(red))
    tap(220, 710, t - 1.5)
    if t > 1.7 && t < 2.2 { rect(30, 140, 380, 500, 26, rgb(white, 1 - (t - 1.7) / 0.5)) }
    if t > 2.1 { alpha(ease((t - 2.1) / 0.4)) { rect(30, 772, 380, 58, 16, rgb(green)); check(66, 801, 1, rgb(white)); text(T("Photo added", "ছবি যোগ হয়েছে"), 92, 786, 300, 24, rgb(white), bold: true) } }
  case 4:
    ctx.saveGState(); NSBezierPath(roundedRect: NSRect(x: 30, y: 140, width: 380, height: 500), xRadius: 26, yRadius: 26).addClip()
    rect(30, 140, 380, 500, 0, rgb(0xE6EBE0))
    rect(60, 170, 120, 130, 10, rgb(0xCFE3C3)); rect(280, 500, 130, 120, 10, rgb(0xC5DDF0))
    for (a, b, w) in [((30.0, 360.0), (410.0, 420.0), 34.0), ((190.0, 140.0), (250.0, 640.0), 30.0), ((30.0, 540.0), (410.0, 250.0), 18.0)] { seg(CGPoint(x: a.0, y: a.1), CGPoint(x: b.0, y: b.1), rgb(white), w) }
    let drop = back((t - 0.5) / 0.7)
    if t > 1.2 { let k = (t - 1.2).truncatingRemainder(dividingBy: 1.3) / 1.3; ring(220, 392, 14 + 80 * k, rgb(red, 1 - k), 5) }
    if t > 0.5 { pin(220, 392 - 200 * (1 - drop), 1.2) }
    ctx.restoreGState()
    alpha(ease((t - 1.4) / 0.4)) { rect(30, 668, 380, 92, 18, rgb(white)); text(T("Shahbag, Dhaka", "শাহবাগ, ঢাকা"), 56, bn ? 678 : 686, 330, 28, rgb(ink), bold: true); text(T("Location confirmed", "জায়গা নিশ্চিত"), 56, 724, 330, 20, rgb(green)) }
  case 5:
    bus(110 - 60 * (1 - ease(t / 0.8)), 170, 1, red)
    text(T("Registration / plate number", "গাড়ির নম্বর"), 30, 340, 380, 22, rgb(muted))
    rect(30, 384, 380, 110, 18, rgb(white)); stroke(30, 384, 380, 110, 18, rgb(ink), 4)
    let plate = "DHAKA METRO\nGA 12-3456"
    text(String(plate.prefix(Int(clamp((t - 0.9) / 1.8) * Double(plate.count)))), 30, 395, 380, 34, rgb(ink), bold: true, center: true)
    alpha(ease((t - 2.8) / 0.4)) { rect(30, 522, 380, 62, 16, rgb(0xE3F1E9)); check(68, 553, 1, rgb(green)); text(T("Read from your photo", "ছবি থেকে পড়া হয়েছে"), 96, bn ? 536 : 540, 300, 22, rgb(green), bold: true) }
    alpha(ease((t - 3.0) / 0.4)) { text(T("Always check before sending", "পাঠানোর আগে মিলিয়ে নিন"), 30, 610, 380, 20, rgb(muted), center: true) }
  case 6:
    text(T("What happened?", "কী ঘটেছে?"), 30, 142, 380, 32, rgb(ink), bold: true)
    rect(30, 208, 380, 290, 20, rgb(white)); stroke(30, 208, 380, 290, 20, rgb(line), 2)
    let said = T("A bus was driving on the wrong side and ignored the signal.", "একটি বাস উল্টো দিক দিয়ে যাচ্ছিল এবং সিগন্যাল মানেনি।")
    let words = said.split(separator: " ")
    text(words.prefix(Int(clamp((t - 0.8) / 2.2) * Double(words.count))).joined(separator: " "), 52, 228, 336, 29, rgb(ink))
    for k in 0..<17 { let h = 10 + 56 * abs(sin(t * 7 + Double(k) * 0.9)) * (t < 3.1 ? 1 : 0.15); rect(62 + Double(k) * 19, 570 - h / 2, 9, h, 4.5, rgb(red, 0.75)) }
    if t < 3.1 { let k = t.truncatingRemainder(dividingBy: 1); ring(220, 700, 52 + 40 * k, rgb(red, 1 - k), 4) }
    circle(220, 700, 52, rgb(red)); rect(207, 672, 26, 40, 13, rgb(white)); seg(CGPoint(x: 220, y: 716), CGPoint(x: 220, y: 730), rgb(white), 5)
    text(T("Voice typing + AI tidy-up", "ভয়েস টাইপিং + AI সহায়তা"), 30, 778, 380, 21, rgb(muted), center: true)
  case 7:
    if t < 2.0 {
      text(T("Review", "যাচাই করুন"), 30, 142, 380, 32, rgb(ink), bold: true)
      for (n, r) in [(T("Violation", "ধরন"), T("Wrong-side driving", "উল্টো পথে গাড়ি")), (T("Evidence", "প্রমাণ"), T("1 photo", "১টি ছবি")), (T("Location", "জায়গা"), T("Shahbag, Dhaka", "শাহবাগ, ঢাকা")), (T("Vehicle", "গাড়ি"), "GA 12-3456")].enumerated() {
        let y = 214 + Double(n) * 106
        alpha(ease((t - Double(n) * 0.1) / 0.3)) { rect(30, y, 380, 90, 18, rgb(white)); text(r.0, 52, y + 12, 330, 19, rgb(muted)); text(r.1, 52, y + 42, 330, 25, rgb(ink), bold: true, maxH: 40) }
      }
      button(T("Submit report", "রিপোর্ট জমা দিন"), 30, 690, 380, red, t - 1.6); tap(220, 724, t - 1.5)
    } else {
      let k = back((t - 2.0) / 0.6)
      circle(220, 330, 92 * k, rgb(green)); check(220, 330, 4.2 * k, rgb(white))
      text(T("Report submitted", "রিপোর্ট জমা হয়েছে"), 30, 460, 380, 34, rgb(ink), bold: true, center: true)
      alpha(ease((t - 2.5) / 0.4)) { rect(50, 546, 340, 132, 20, rgb(white)); text(T("Your tracking code", "আপনার ট্র্যাকিং কোড"), 50, 564, 340, 20, rgb(muted), center: true); text("TDB-2026-000000", 50, 610, 340, 30, rgb(red), bold: true, center: true) }
    }
  default: break
  }
}

// ── whole scenes ──
func road(_ t: Double, _ y: Double) {
  rect(0, y, W, 130, 0, rgb(0x2B3440))
  for d in 0..<16 { rect((Double(d) * 150 - (t * 120).truncatingRemainder(dividingBy: 150)), y + 60, 70, 10, 5, rgb(white, 0.6)) }
  bus((t * 190).truncatingRemainder(dividingBy: W + 400) - 260, y - 62, 1, red)
  bus(W - (t * 150 + 700).truncatingRemainder(dividingBy: W + 400), y - 36, 0.75, green)
}
func dispatch(_ t: Double) {
  let y = 610.0
  let nodes = [(330.0, T("Citizen report", "নাগরিকের রিপোর্ট")), (960.0, T("Nearest traffic zone", "কাছের ট্রাফিক জোন")), (1590.0, T("Officer assigned", "কর্মকর্তা বরাদ্দ"))]
  seg(CGPoint(x: 330, y: y), CGPoint(x: 1590, y: y), rgb(line), 10, dash: [4, 26])
  let p1 = ease((t - 0.8) / 1.6), p2 = ease((t - 4.6) / 1.4)
  if p1 > 0 { seg(CGPoint(x: 330, y: y), CGPoint(x: 330 + 630 * p1, y: y), rgb(red), 10) }
  if p2 > 0 { seg(CGPoint(x: 960, y: y), CGPoint(x: 960 + 630 * p2, y: y), rgb(green), 10) }
  for (n, node) in nodes.enumerated() {
    let on = n == 0 || (n == 1 && p1 >= 0.99) || (n == 2 && p2 >= 0.99)
    alpha(ease((t - Double(n) * 0.2) / 0.5)) {
      circle(node.0, y, 112, rgb(white)); ring(node.0, y, 112, rgb(on ? (n == 2 ? green : red) : line), 8)
      if n == 0 { pin(node.0, y + 44, 1.2) }
      else if n == 1 { rect(node.0 - 56, y - 24, 112, 70, 8, rgb(ink)); rect(node.0 - 70, y - 48, 140, 26, 8, rgb(red)); rect(node.0 - 36, y - 6, 30, 28, 4, rgb(0xDCEBFA)); rect(node.0 + 8, y - 6, 28, 52, 4, rgb(0xDCEBFA)) }
      else { circle(node.0, y - 24, 30, rgb(on ? green : muted)); rect(node.0 - 46, y + 16, 92, 48, 24, rgb(on ? green : muted)); rect(node.0 - 34, y - 62, 68, 16, 8, rgb(ink)) }
      text(node.1, node.0 - 250, y + 140, 500, 34, rgb(ink), bold: true, center: true)
    }
  }
  if t > 2.4 && t < 4.8 {
    let left = Int(120 - clamp((t - 2.4) / 2.2) * 120)
    alpha(ease((t - 2.4) / 0.3)) { rect(860, y - 230, 200, 76, 38, rgb(ink)); text(String(format: "%d:%02d", left / 60, left % 60), 860, y - 214, 200, 36, rgb(white), bold: true, center: true) }
  }
  if t > 6.0 { alpha(ease((t - 6.0) / 0.4)) { circle(1668, y - 80, 34, rgb(green)); check(1668, y - 80, 1.6, rgb(white)) } }
}

func scene(_ i: Int, _ t: Double) {
  let c = copy[i]
  rect(0, 0, W, H, 0, rgb(paper))
  if i == 0 || i == 9 {
    let k = back(t / 0.8)
    logo(W / 2 - 85 * k, 210 - 85 * k, 170 * k)
    text("TRAFFIX", 0, 310, W, 46, rgb(ink), bold: true, center: true)
    alpha(ease((t - 0.3) / 0.6)) { text(c.title, 160, 420 + 30 * (1 - ease((t - 0.3) / 0.6)), W - 320, 78, rgb(ink), bold: true, center: true, maxH: 130) }
    alpha(ease((t - 0.9) / 0.6)) { text(c.detail, 160, 560, W - 320, 40, rgb(muted), center: true) }
    if i == 9 { alpha(ease((t - 1.5) / 0.5)) { rect(W / 2 - 220, 650, 440, 84, 42, rgb(red)); text(T("Report now", "এখনই রিপোর্ট করুন"), W / 2 - 220, bn ? 670 : 672, 440, 34, rgb(white), bold: true, center: true) } }
    road(t, 830)
    return
  }
  logo(90, 60, 70); text("TRAFFIX", 176, 76, 300, 34, rgb(ink), bold: true)
  let slide = 40 * (1 - ease(t / 0.6))
  if i == 8 {
    alpha(ease(t / 0.5)) {
      text(c.step, 160, 170 + slide, W - 320, 30, rgb(red), bold: true, center: true)
      text(c.title, 160, 224 + slide, W - 320, 68, rgb(ink), bold: true, center: true, maxH: 110)
      text(c.detail, 160, 330 + slide, W - 320, 34, rgb(muted), center: true)
    }
    dispatch(t)
  } else {
    alpha(ease(t / 0.5)) {
      rect(150, 300 + slide, bn ? 130 : 150, 56, 28, rgb(red)); text(c.step, 150, (bn ? 310 : 313) + slide, bn ? 130 : 150, 26, rgb(white), bold: true, center: true)
      let h = text(c.title, 150, 390 + slide, 880, 82, rgb(ink), bold: true, maxH: 220)
      text(c.detail, 150, 420 + slide + h, 880, 38, rgb(muted), maxH: 120)
    }
    // phone
    let px = 1240.0, py = 40 + 60 * (1 - ease(t / 0.6))
    ctx.saveGState(); ctx.setShadow(offset: CGSize(width: 0, height: -24), blur: 60, color: rgb(ink, 0.22).cgColor); rect(px, py, 468, 890, 64, rgb(ink)); ctx.restoreGState()
    rect(px + 14, py + 14, 440, 862, 52, rgb(paper))
    ctx.saveGState(); NSBezierPath(roundedRect: NSRect(x: px + 14, y: py + 14, width: 440, height: 862), xRadius: 52, yRadius: 52).addClip()
    ctx.translateBy(x: px + 14, y: py + 26); screen(i, t); ctx.restoreGState()
  }
}

func frame(_ time: Double) {
  var i = 0
  while i < 9 && time >= timing.cues[i + 1] { i += 1 }
  let t = time - timing.cues[i]
  rect(0, 0, W, H, 0, rgb(paper))
  if i > 0 && t < 0.3 { scene(i - 1, time - timing.cues[i - 1]); alpha(t / 0.3) { scene(i, t) } } else { scene(i, t) }
  // caption + progress
  alpha(ease(t / 0.3)) {
    rect(150, 966, W - 300, 74, 37, rgb(ink, 0.9))
    text(copy[i].caption, 180, bn ? 981 : 984, W - 360, 31, rgb(white), center: true, maxH: 48)
  }
  rect(0, H - 12, W, 12, 0, rgb(line)); rect(0, H - 12, W * min(1, time / total), 12, 0, rgb(red))
}

func draw(into buffer: CVPixelBuffer?, _ time: Double) -> CGImage? {
  if let b = buffer { CVPixelBufferLockBaseAddress(b, []) }
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  let info = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
  ctx = CGContext(data: buffer.map { CVPixelBufferGetBaseAddress($0) } ?? nil, width: Int(W), height: Int(H), bitsPerComponent: 8,
                  bytesPerRow: buffer.map { CVPixelBufferGetBytesPerRow($0) } ?? 0, space: space, bitmapInfo: info)
  ctx.translateBy(x: 0, y: H); ctx.scaleBy(x: 1, y: -1)
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: true)
  frame(time)
  NSGraphicsContext.restoreGraphicsState()
  let image = buffer == nil ? ctx.makeImage() : nil
  if let b = buffer { CVPixelBufferUnlockBaseAddress(b, []) }
  return image
}

if args.count > 6 {  // still frame for review
  let image = draw(into: nil, Double(args[5])!)!
  try! NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[6]))
  exit(0)
}

let out = URL(fileURLWithPath: args[4]), silent = URL(fileURLWithPath: args[4] + ".silent.mp4")
try? FileManager.default.removeItem(at: out); try? FileManager.default.removeItem(at: silent)
let writer = try! AVAssetWriter(outputURL: silent, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: Int(W), AVVideoHeightKey: Int(H),
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_800_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel]])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: Int(W), kCVPixelBufferHeightKey as String: Int(H)])
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
for n in 0..<Int(total * FPS) {
  autoreleasepool {
    while !input.isReadyForMoreMediaData { usleep(2000) }
    var buffer: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
    _ = draw(into: buffer!, Double(n) / FPS)
    adaptor.append(buffer!, withPresentationTime: CMTime(value: CMTimeValue(n), timescale: CMTimeScale(FPS)))
  }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }; done.wait()

// add the narration without re-encoding
Task {
  let video = AVURLAsset(url: silent), audio = AVURLAsset(url: URL(fileURLWithPath: args[3]))
  let mix = AVMutableComposition()
  let v = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
  let a = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
  let vd = try await video.load(.duration), ad = try await audio.load(.duration)
  try v.insertTimeRange(CMTimeRange(start: .zero, duration: vd), of: try await video.loadTracks(withMediaType: .video)[0], at: .zero)
  try a.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(ad, vd)), of: try await audio.loadTracks(withMediaType: .audio)[0], at: .zero)
  let export = AVAssetExportSession(asset: mix, presetName: AVAssetExportPresetPassthrough)!
  export.shouldOptimizeForNetworkUse = true
  try await export.export(to: out, as: .mp4)
  try? FileManager.default.removeItem(at: silent)
  print("ok", CMTimeGetSeconds(vd))
  done.signal()
}
done.wait()
