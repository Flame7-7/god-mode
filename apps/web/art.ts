export const W = 480,
  H = 300
type Pen = CanvasRenderingContext2D
const ink = "#392f39"
export function box(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), w, h)
}
export function terrain() {
  const map = document.createElement("canvas")
  map.width = W
  map.height = H
  const c = map.getContext("2d")!
  let seed = 117
  const rand = (n: number) =>
    Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n)
  const r = box.bind(null, c)
  r(0, 0, W, H, "#95be60")
  for (let i = 0; i < 5500; i++) {
    const x = rand(W),
      y = rand(H)
    r(
      x,
      y,
      rand(8) + 1,
      2,
      ["#86b65b", "#a6c968", "#8eb95c", "#b3ce69"][rand(4)],
    )
    if (i % 6 === 0) {
      r(x, y, 1, 3, "#659c55")
      r(x + 2, y + 1, 1, 2, "#659c55")
    }
    if (i % 15 === 0)
      r(x, y - 1, 2, 2, ["#fff5af", "#fff4d1", "#ff9465"][rand(3)])
  }
  function path(x: number, y: number, u: number, v: number) {
    const steps = Math.max(Math.abs(x - u), Math.abs(y - v))
    for (let i = 0; i <= steps; i++) {
      const a = x + ((u - x) * i) / steps,
        b = y + ((v - y) * i) / steps
      r(a - 8 - rand(3), b - 7 - rand(2), 18 + rand(3), 16, "#d3b56c")
      r(a - 7, b - 6, 15, 13, "#efd08a")
      r(a + rand(14) - 7, b + rand(12) - 6, 3, 1, "#ddb876")
    }
  }
  path(0, 151, 480, 151)
  path(75, 72, 350, 72)
  path(60, 244, 345, 244)
  for (const x of [78, 220, 345]) path(x, 72, x, 244)
  path(150, 151, 150, 244)
  path(289, 72, 289, 151)
  for (let i = 0; i < 2600; i++) {
    const x = rand(380),
      y = rand(300)
    const onRoad =
      (x >= 67 && x < 355 && (Math.abs(y - 72) < 7 || Math.abs(y - 244) < 7)) ||
      Math.abs(y - 151) < 8 ||
      (y > 72 && y < 244 && [78, 220, 345].some((k) => Math.abs(k - x) < 7))
    if (onRoad)
      r(x, y, rand(5) + 1, rand(2) + 1, rand(2) ? "#e5bd77" : "#f0ce8c")
  }
  for (let y = 0; y < H; y++) {
    const x = 407 + 2 * Math.round(7 * Math.sin(y / 35) + 4 * Math.sin(y / 17))
    for (const [i, col] of [
      "#508952",
      "#906343",
      "#ffdb89",
      "#99e5c8",
      "#51bac1",
      "#429ec1",
    ].entries())
      r(x + i * 2, y, 39 - i * 4, 1, col)
    r(x + 6 + rand(23), y, rand(6) + 1, 1, rand(3) ? "#62c6ce" : "#a2e8d8")
  }
  for (let x = 366; x < 450; x += 6) {
    r(x, 141, 6, 24, "#633f36")
    r(x, 142, 5, 19, "#c17b4b")
    r(x, 143, 2, 17, "#efae6b")
    if (x % 12 === 6)
      for (const y of [137, 157]) {
        r(x, y, 5, 9, ink)
        r(x + 1, y, 3, 5, "#b57548")
        r(x + 1, y, 3, 2, "#f8cf85")
      }
  }
  function tree(x: number, y: number, k: number) {
    r(x - 11, y - 3, 23, 5, "#53864a")
    r(x - 3, y - 17, 6, 17, ink)
    r(x - 2, y - 10, 3, 10, "#98603e")
    const colors = [
      ["#20574a", "#34754b", "#579743", "#88b648"],
      ["#25534b", "#347b57", "#53a15b", "#9ec74e"],
      ["#984b36", "#cd682f", "#ed9738", "#ffd35e"],
    ][k]
    for (let j = 0; j < 3; j++) {
      const w = 14 - j * 3
      for (let a = w - 2; a >= 0; a -= 2) {
        const b = y - 8 - j * 9 - a
        r(x - w + a, b, (w - a) * 2, 5, colors[0])
        r(x - w + a + 1, b, (w - a) * 2 - 2, 3, colors[1])
        r(x - w + a + 1, b, w - a, 2, colors[2])
        r(x - w + a + 1, b, 3, 2, colors[3])
        r(x + 1, b, 2, 2, colors[2])
      }
    }
  }
  for (let y = -2; y < 325; y += 16)
    for (let x = -2; x < 500; x += 17) {
      if (
        (y < 30 || y > 277 || x < 26 || x > 455) &&
        Math.abs(y - 150) > 20 &&
        !(x > 380 && x < 450)
      )
        tree(x + rand(9), y + rand(9), rand(8) < 7 ? rand(2) : 2)
    }
  for (const [x, y] of [
    [40, 72],
    [114, 114],
    [128, 119],
    [182, 62],
    [259, 66],
    [378, 66],
    [38, 202],
    [112, 226],
    [193, 202],
    [313, 243],
    [375, 231],
    [451, 110],
    [450, 249],
    [268, 272],
  ])
    tree(x, y, rand(3))
  function house(x: number, y: number, k: number) {
    const [deep, mid, top] = [
      ["#873934", "#c95036", "#fa8752"],
      ["#384464", "#526283", "#80a1b2"],
      ["#8d4d31", "#cf7339", "#ffbb55"],
    ][k]
    r(x - 24, y - 4, 50, 7, "#719347")
    r(x - 21, y - 26, 42, 27, ink)
    r(x - 19, y - 23, 38, 21, "#ffda95")
    for (const i of [-18, -7, 6, 17]) r(x + i, y - 21, 2, 20, "#955535")
    r(x - 5, y - 15, 11, 16, ink)
    r(x - 3, y - 13, 7, 13, "#a15c37")
    r(x + 1, y - 7, 2, 2, "#ffdc75")
    for (const a of [-16, 9]) {
      r(x + a, y - 15, 8, 10, ink)
      r(x + a + 1, y - 14, 6, 7, "#ffa941")
      r(x + a + 1, y - 11, 6, 4, "#ffe987")
      r(x + a + 3, y - 14, 1, 8, ink)
    }
    r(x + 9, y - 45, 8, 19, ink)
    r(x + 10, y - 44, 6, 16, "#ac6853")
    for (let j = 0; j < 8; j++) {
      const w = 26 - j * 2,
        b = y - 22 - j * 3
      r(x - w, b, 2 * w, 5, ink)
      r(x - w + 2, b, 2 * w - 4, 3, deep)
      r(x - w + 2, b, 2 * w - 4, 2, mid)
      for (let a = -w + 3; a < w - 5; a += 7) r(x + a + rand(2), b, 4, 1, top)
    }
    for (let j = 0; j < 6; j++) {
      const w = 22 - j * 2
      for (let a = -w; a < w; a += 6)
        r(x + a, y - 23 - j * 3, 4, 1, rand(3) ? mid : top)
    }
    r(x - 12, y - 45, 24, 2, top)
    r(x - 6, y, 13, 2, "#f2c688")
  }
  for (const [i, x] of [77, 151, 220, 345].entries()) {
    house(x, 68, [0, 1, 2, 0][i])
    house(x, 240, [1, 0, 0, 1][i])
  }
  for (let y = 95; y < 132; y += 7)
    for (let x = 33; x < 71; x += 4) {
      r(x, y, 4, 6, "#a96337")
      r(x, y - 3, 2, 7, "#ffd64c")
      r(x, y - 4, 3, 3, "#fff080")
    }
  for (const y of [99, 137]) {
    r(28, y - 4, 46, 3, "#9d5935")
    for (let x = 28; x < 76; x += 10) {
      r(x, y - 8, 4, 10, "#794731")
      r(x, y - 8, 3, 8, "#df9c50")
    }
  }
  for (const x of [270, 306]) r(x, 111, 4, 26, ink)
  r(266, 126, 48, 12, ink)
  r(268, 128, 44, 8, "#be7542")
  for (let i = 0; i < 7; i++) {
    r(266 + i * 7, 100, 7, 16, i % 2 ? "#fff0bd" : "#ed5b45")
    r(266 + i * 7, 114, 7, 4, i % 2 ? "#dcb578" : "#b63d34")
    r(270 + i * 6, 124, 5, 4, i % 2 ? "#99c045" : "#ff8549")
  }
  r(209, 144, 24, 11, ink)
  r(211, 145, 20, 8, "#a09b90")
  r(213, 145, 16, 4, "#52c5d3")
  for (const x of [210, 228]) r(x, 132, 3, 15, "#683c31")
  for (let i = 0; i < 6; i++)
    r(205 + i * 2, 132 - i * 2, 32 - 4 * i, 3, i % 2 ? "#944132" : "#ed7047")
  // Village shrine and roadside lanterns
  r(262, 103, 13, 5, ink)
  r(264, 88, 9, 16, "#877d78")
  r(266, 89, 5, 12, "#e3d6a8")
  r(260, 86, 17, 4, ink)
  r(263, 82, 11, 5, "#62617b")
  r(267, 77, 3, 6, "#ffc844")
  for (const [x, y] of [
    [96, 137],
    [246, 168],
    [327, 135],
    [124, 244],
    [190, 91],
    [355, 211],
  ]) {
    r(x, y - 14, 3, 15, ink)
    r(x - 2, y - 18, 7, 9, ink)
    r(x - 1, y - 17, 5, 6, "#f89837")
    r(x, y - 16, 3, 4, "#fff9ac")
  }
  return map
}

export function person(
  c: Pen,
  x: number,
  y: number,
  i: number,
  frame: number,
  halo?: string,
) {
  const r = (a: number, b: number, w: number, h: number, col: string) =>
    box(c, x + a, y + b, w, h, col)
  const hair = [
    "#713629",
    "#d78c35",
    "#422736",
    "#b54a28",
    "#eee2bf",
    "#352837",
  ][i % 6]
  const shirt = ["#e45642", "#438bcf", "#bc69bd", "#f4ab39", "#4fad8d"][i % 5]
  const skin = ["#ffcf91", "#cf8358", "#ffddb4", "#99503a"][i % 4]
  r(-6, -2, 13, 3, "#29442a66")
  if (halo) {
    r(-7, -19, 15, 18, halo)
    r(-5, -21, 11, 22, halo)
  }
  r(-4, -6, 3, 6 - frame, ink)
  r(2, -6, 3, 5 + frame, ink)
  r(-5, -10, 11, 7, ink)
  r(-4, -10, 9, 5, shirt)
  r(-1, -9, 2, 4, "#fff5c3")
  r(-6, -7, 2, 3, skin)
  r(5, -7, 2, 3, skin)
  r(-5, -17, 11, 9, ink)
  r(-4, -18, 9, 2, ink)
  r(-4, -16, 9, 7, skin)
  r(-4, -17, 9, 3, hair)
  r(-4, -14, 2, 3, hair)
  r(-1, -13, 1, 2, ink)
  r(3, -13, 1, 2, ink)
  if (i % 5 === 0) {
    r(-7, -16, 15, 2, ink)
    r(-6, -16, 13, 1, "#ffda70")
    r(-4, -19, 9, 3, "#e5a641")
  }
}
