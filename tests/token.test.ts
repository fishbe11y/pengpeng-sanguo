import { describe, expect, it } from "vitest";
import { tokenCharColor } from "../src/content/sanguo/palette";
import { C, hex } from "../src/content/sanguo/palette";

describe("圆内字颜色按底色亮度自动选", () => {
  it("亮底(白/黄圆)用墨字,暗底用米白字", () => {
    expect(tokenCharColor(0xffffff, false)).toBe(hex(C.black(2)));
    expect(tokenCharColor(0xfacf00, false)).toBe(hex(C.black(2))); // 华佗黄
    expect(tokenCharColor(C.red(0), false)).toBe(hex(C.fg(0)));
    expect(tokenCharColor(0x5b8bd0, false)).toBe(hex(C.fg(0))); // 蓝
  });

  it("蛇首:暗底黄字,亮底朱红字", () => {
    expect(tokenCharColor(0x5b8bd0, true)).toBe(hex(C.yellow(0)));
    expect(tokenCharColor(0xfacf00, true)).toBe(hex(C.red(2)));
  });
});
