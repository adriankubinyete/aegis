import { expect, test } from "bun:test";
import { deviceText, originText } from "./origin";

const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

test("the common browsers and systems", () => {
  expect(deviceText(WIN)).toBe("Chrome no Windows");
  expect(deviceText(`${WIN} Edg/143.0.0.0`)).toBe("Edge no Windows");
  expect(deviceText("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe("Firefox no Linux");
  const ios = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
  expect(deviceText(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${ios} Version/18.5 Mobile/15E148 Safari/604.1`)).toBe(
    "Safari no iPhone",
  );
  expect(deviceText(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${ios} Version/18.5 Safari/605.1.15`)).toBe("Safari no macOS");
  expect(
    deviceText("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"),
  ).toBe("Chrome no Android");
});

test("a script gives its own name, cut short", () => {
  expect(deviceText("curl/8.4.0")).toBe("curl/8.4.0");
  expect(deviceText("x".repeat(300))).toHaveLength(40);
  expect(deviceText("")).toBe("navegador desconhecido");
});

test("an event says what it knows, and nothing for anything else", () => {
  expect(originText({ ip: "203.0.113.7", userAgent: WIN })).toBe("Chrome no Windows · 203.0.113.7");
  expect(originText({ ip: "203.0.113.7" })).toBe("203.0.113.7");
  for (const other of [null, undefined, "x", {}, { ip: 1, userAgent: {} }]) expect(originText(other)).toBeNull();
});
