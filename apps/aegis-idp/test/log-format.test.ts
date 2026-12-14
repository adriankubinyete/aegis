import { describe, expect, test } from "bun:test";
import { consoleStream, formatLine } from "../src/common/log-format";

const time = Date.UTC(2026, 11, 14, 17, 2, 11);
const hhmmss = new Date(time).toTimeString().slice(0, 8);
const plain = (r: Record<string, unknown>) => formatLine({ time, level: 30, pid: 1, hostname: "h", ...r }, { color: false });

describe("formatLine", () => {
  test("time, padded level, namespace and message", () => {
    expect(plain({ ns: "redis", msg: "connected" })).toBe(`${hhmmss} info  [redis]  connected`);
  });

  test("a line without a namespace shows [app]", () => {
    expect(plain({ msg: "hi" })).toBe(`${hhmmss} info  [app]    hi`);
  });

  test("request id: first 8 characters, only when present", () => {
    expect(plain({ ns: "http", reqId: "3f9a12bc-70e4-46a3-8ea1-d2fdb4163fbf", msg: "x" })).toContain(" req=3f9a12bc x");
    expect(plain({ ns: "http", msg: "x" })).not.toContain("req=");
  });

  test("the access line reads as method, route, status and duration", () => {
    const line = plain({ ns: "http", msg: "request", method: "GET", route: "/authorize", status: 302, durationMs: 12.4, actorId: "u1" });
    expect(line).toContain("GET /authorize 302 12ms");
    expect(line).toContain("actorId=u1");
    for (const k of ["method=", "route=", "status=", "durationMs="]) expect(line).not.toContain(k);
  });

  test("extra fields on the same line, never pid, hostname, time or level", () => {
    const line = plain({ msg: "m", email: "a@b", n: 2, o: { x: 1 }, s: "two words", z: null });
    expect(line).toEndWith(`m  email=a@b n=2 o={"x":1} s="two words" z=null`);
    for (const k of ["pid=", "hostname=", "time=", "level="]) expect(line).not.toContain(k);
  });

  test("an error prints its stack on the next lines; a string error stays a field", () => {
    const line = plain({ level: 50, msg: "unhandled error", err: { type: "Error", message: "boom", stack: "Error: boom\n    at x" } });
    expect(line.split("\n")).toEqual([`${hhmmss} error [app]    unhandled error`, "  Error: boom", "      at x"]);
    expect(plain({ level: 40, msg: "mail failed", err: "connect ECONNREFUSED" })).toEndWith(`mail failed  err="connect ECONNREFUSED"`);
  });

  test("level names", () => {
    expect(plain({ level: 10, msg: "m" })).toContain(" trace ");
    expect(plain({ level: 20, msg: "m" })).toContain(" debug ");
    expect(plain({ level: 40, msg: "m" })).toContain(" warn  ");
    expect(plain({ level: 60, msg: "m" })).toContain(" fatal ");
  });

  test("colors: red error, cyan namespace, gray request id", () => {
    const line = formatLine({ time, level: 50, ns: "http", reqId: "3f9a12bc-x", msg: "m" }, { color: true });
    expect(line).toContain("\x1b[31merror");
    expect(line).toContain("\x1b[36m[http]");
    expect(line).toContain("\x1b[90mreq=3f9a12bc");
  });
});

describe("consoleStream", () => {
  test("formats JSON lines and passes anything else through", () => {
    const out: string[] = [];
    const s = consoleStream({ color: false, out: { write: (x) => void out.push(x) } });
    s.write(`${JSON.stringify({ time, level: 30, msg: "hello" })}\n`);
    s.write("not json\n");
    s.write("42\n");
    expect(out).toEqual([`${hhmmss} info  [app]    hello\n`, "not json\n", "42\n"]);
  });
});

describe("review fixes", () => {
  test("err null or a stack that is not a string never throws", () => {
    expect(plain({ msg: "m", err: null })).toEndWith("m  err=null");
    expect(plain({ msg: "m", err: { message: "x", stack: 123 } })).toContain(`err={"message":"x","stack":123}`);
  });

  test("an error without a stack is encoded once", () => {
    expect(plain({ msg: "m", err: { type: "Error", message: "boom" } })).toEndWith(`m  err={"type":"Error","message":"boom"}`);
  });

  test("aggregate errors and extra error fields reach the console", () => {
    const line = plain({
      level: 50,
      msg: "db down",
      err: {
        type: "AggregateError",
        message: "",
        stack: "AggregateError\n    at connect",
        code: "ECONNREFUSED",
        aggregateErrors: [
          { type: "Error", message: "connect ECONNREFUSED ::1:5432", stack: "Error: connect ECONNREFUSED ::1:5432\n    at a" },
        ],
      },
    });
    expect(line).toContain("err.code=ECONNREFUSED");
    expect(line).toContain("\n  Error: connect ECONNREFUSED ::1:5432");
  });

  test("control characters cannot break the line or inject colors", () => {
    const line = plain({ msg: "line1\nline2", email: "x\x1b[31mred" });
    expect(line.split("\n")).toHaveLength(1);
    expect(line).toContain("line1\\nline2");
    expect(line).not.toContain("\x1b");
  });

  test("a formatter failure falls back to the raw line", () => {
    const out: string[] = [];
    const s = consoleStream({ color: false, out: { write: (x) => void out.push(x) } });
    const raw = `${JSON.stringify({
      time,
      level: 30,
      msg: "m",
      get err() {
        return undefined;
      },
    })}\n`;
    s.write(raw);
    const weird = `{"time":${time},"level":30,"msg":{"toString":1}}\n`;
    s.write(weird);
    expect(out).toHaveLength(2);
  });
});
