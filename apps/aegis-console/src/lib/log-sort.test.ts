import { expect, test } from "bun:test";
import { type LogField, sortLogs } from "./log-sort";

const rows = [
  { n: 1, time: 5, status: 200, durationMs: 9.5, ns: "http", msg: "b" },
  { n: 2, time: 5, ns: "boot", msg: "c" },
  { n: 3, time: 4, status: 500, durationMs: 100, ns: "http", msg: "a" },
];
const order = (sort: LogField, dir: "asc" | "desc") => sortLogs(rows, { sort, dir }, (r) => r.msg).map((r) => r.n);

test("time is the order of the files, or its reverse", () => {
  expect(order("time", "desc")).toEqual([1, 2, 3]);
  expect(order("time", "asc")).toEqual([3, 2, 1]);
});

test("numbers as numbers; a line without the value goes last both ways", () => {
  expect(order("durationMs", "desc")).toEqual([3, 1, 2]);
  expect(order("durationMs", "asc")).toEqual([1, 3, 2]);
  expect(order("status", "desc")).toEqual([3, 1, 2]);
});

test("text, and equal values keep their order", () => {
  expect(order("text", "asc")).toEqual([3, 1, 2]);
  expect(order("ns", "asc")).toEqual([2, 1, 3]);
});
