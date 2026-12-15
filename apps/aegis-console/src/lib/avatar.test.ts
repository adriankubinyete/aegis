import { expect, test } from "bun:test";
import { avatarColor, imageUrl, initials } from "./avatar";

test("initials: the first letter of each word, at most 3, upper case", () => {
  expect(initials("Wasd WDafoSA fosAMOFa")).toBe("WWF");
  expect(initials("Batata Frita Telecom")).toBe("BFT");
  expect(initials("  adrian   kubinyete ")).toBe("AK");
  expect(initials("Um Dois Tres Quatro")).toBe("UDT");
  expect(initials("Ágata")).toBe("Á");
  expect(initials("")).toBe("?");
  expect(initials("[AT] Adrian")).toBe("AA"); // symbols are skipped
  expect(initials("jane@demo.test")).toBe("J");
  expect(initials("--- ")).toBe("?");
});

test("color: the same id always gets the same color; different ids spread out", () => {
  expect(avatarColor("abc")).toBe(avatarColor("abc"));
  const ids = Array.from({ length: 40 }, (_, i) => `id-${i}`);
  expect(new Set(ids.map(avatarColor)).size).toBeGreaterThan(5);
});

test("image URL only when there is an image, versioned by the change time", () => {
  expect(imageUrl("orgs", "o1", null, "icon")).toBeNull();
  expect(imageUrl("users", "u1", "2026-12-15T10:00:00.000Z", "avatar")).toBe(
    `/users/u1/avatar?v=${Date.parse("2026-12-15T10:00:00.000Z")}`,
  );
});
