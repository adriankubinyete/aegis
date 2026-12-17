import { expect, test } from "bun:test";
import { IMAGE_MAX, imageError, size, UPLOAD_MAX, uploadError } from "./file-rules";

test("image: png, jpg or webp up to 1 MB, never svg", () => {
  expect(imageError({ type: "image/png", size: 1000 })).toBeNull();
  expect(imageError({ type: "image/webp", size: IMAGE_MAX })).toBeNull();
  expect(imageError({ type: "image/svg+xml", size: 10 })).toBe("Use PNG, JPG ou WebP.");
  expect(imageError({ type: "image/jpeg", size: IMAGE_MAX + 1 })).toBe("A imagem tem 1,0 MB. O máximo é 1 MB.");
});

test("upload: csv or json, up to 5 MB each, at most 5 files", () => {
  expect(uploadError({ name: "users.CSV", size: 10 }, 0)).toBeNull();
  expect(uploadError({ name: "users.xlsx", size: 10 }, 0)).toBe("Tipo não aceito: use CSV ou JSON.");
  expect(uploadError({ name: "big.json", size: UPLOAD_MAX + 1 }, 0)).toBe("5,0 MB: o máximo é 5 MB.");
  expect(uploadError({ name: "six.csv", size: 10 }, 5)).toBe("Limite de 5 arquivos.");
});

test("sizes", () => {
  expect(size(10)).toBe("1 KB");
  expect(size(2048)).toBe("2 KB");
  expect(size(3 * 1024 * 1024)).toBe("3,0 MB");
});
