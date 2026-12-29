import { expect, test } from "bun:test";
import { errorOf, errorQuery, fromFile, sameLine } from "./log-related";

test("the search text is the end of the message, within the API's limit", () => {
  expect(errorQuery("\nInvalid `x.findUnique()` invocation:\n\n\nThe column `a` does not exist.\n")).toBe("The column `a` does not exist.");
  expect(errorQuery("x".repeat(300))).toHaveLength(100);
  for (const none of [undefined, null, 5, "", " \n ", "ab"]) expect(errorQuery(none)).toBeNull();
});

test("a 500 takes the error of its own request", () => {
  const err = { message: "boom" };
  expect(errorOf({ status: 500 }, [{ status: 500 }, { err }])).toBe(err);
  expect(errorOf({ err }, [])).toBe(err);
  expect(errorOf({ status: 500 }, [])).toBeUndefined();
});

test("the same line in two answers; another line of the same request is not it", () => {
  const a = { time: 1, msg: "request", reqId: "r", route: "/x", logFile: "f" };
  expect(sameLine(a, { ...a })).toBe(true);
  expect(sameLine(a, { ...a, msg: "unhandled error" })).toBe(false);
  expect(fromFile(a)).toBe(`f:${Number.MAX_SAFE_INTEGER}`);
  expect(fromFile({})).toBeUndefined();
});
