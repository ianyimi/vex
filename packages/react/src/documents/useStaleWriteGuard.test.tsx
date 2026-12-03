import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { useForm } from "@tanstack/react-form";
import { ConvexError } from "convex/values";
import { fingerprintValue, STALE_WRITE_ERROR_CODE, type AdminField, type VexWriteBase } from "@vexcms/core";
import { isFieldKeyDirty } from "../forms/changedValues";
import { useLiveFieldMerge } from "../fields/useLiveFieldMerge";
import type { AnyFormApi } from "../forms";
import { useStaleWriteGuard, type StaleWriteGuard } from "./useStaleWriteGuard";

type Doc = { name: string; price: number };

const FIELD_KEYS = ["name", "price"] as const;
const FIELDS: Record<string, AdminField> = {};

function renderGuard(initialDocument: Doc, options: { isViewingVersion?: boolean } = {}) {
  const formRef: { current: AnyFormApi | undefined } = { current: undefined };
  const guardRef: { current: StaleWriteGuard | undefined } = { current: undefined };
  const onLeaveVersion = vi.fn();

  function Harness(props: { document: Doc; isViewingVersion: boolean }) {
    const form = useForm({ defaultValues: props.document });
    formRef.current = form as AnyFormApi;
    useLiveFieldMerge({ form: form as AnyFormApi, document: props.document, fields: FIELDS, fieldKeys: FIELD_KEYS });
    guardRef.current = useStaleWriteGuard({
      form: form as AnyFormApi,
      document: props.document,
      fieldKeys: FIELD_KEYS,
      isViewingVersion: props.isViewingVersion,
      onLeaveVersion,
    });
    return (
      <>
        <form.Field name="name">{() => null}</form.Field>
        <form.Field name="price">{() => null}</form.Field>
      </>
    );
  }

  let isViewingVersion = options.isViewingVersion ?? false;
  let document = initialDocument;
  const view = render(<Harness document={document} isViewingVersion={isViewingVersion} />);
  const rerender = () => view.rerender(<Harness document={document} isViewingVersion={isViewingVersion} />);
  return {
    form: () => formRef.current!,
    guard: () => guardRef.current!,
    onLeaveVersion,
    setDocument: (next: Doc) => {
      document = next;
      act(rerender);
    },
    setViewingVersion: (next: boolean) => {
      isViewingVersion = next;
      act(rerender);
    },
  };
}

function edit(form: AnyFormApi, key: string, value: unknown): void {
  act(() => {
    form.setFieldValue(key, value);
  });
}

function staleError(fields: string[]) {
  return new ConvexError({ code: STALE_WRITE_ERROR_CODE, message: "stale", fields });
}

async function sentBase(guard: StaleWriteGuard, changes: Record<string, unknown>): Promise<VexWriteBase> {
  const write = vi.fn(async (base: VexWriteBase) => ({ id: "doc", base: {} as VexWriteBase, sent: base }));
  await act(() => guard.runWrite({ changes, write }));
  return write.mock.calls[0]![0];
}

describe("useStaleWriteGuard", () => {
  it("sends the value a field showed when editing started, even after the live row moves on", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "Mine");

    harness.setDocument({ name: "Theirs", price: 10 });

    expect(await sentBase(harness.guard(), { name: "Mine" })).toEqual({ name: fingerprintValue("Widget") });
  });

  it("keeps a clean field's base on the live row, so editing after a live change sends the new value", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    harness.setDocument({ name: "Renamed", price: 10 });
    edit(harness.form(), "name", "Mine");

    expect(await sentBase(harness.guard(), { name: "Mine" })).toEqual({ name: fingerprintValue("Renamed") });
  });

  it("adopts the base a write returns for the keys it sent", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "Mine");
    await act(() =>
      harness.guard().runWrite({
        changes: { name: "Mine" },
        write: async () => ({ id: "doc", base: { name: "stored-fingerprint" } }),
      }),
    );
    edit(harness.form(), "name", "Mine again");

    expect(await sentBase(harness.guard(), { name: "Mine again" })).toEqual({ name: "stored-fingerprint" });
  });

  it("runs writes one at a time, reading each base when its turn comes", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "Mine");
    let release: () => void = () => {};
    const first = harness.guard().runWrite({
      changes: { name: "Mine" },
      write: () =>
        new Promise((resolve) => {
          release = () => resolve({ id: "doc", base: { name: "after-first" } });
        }),
    });
    const secondWrite = vi.fn(async (_base: VexWriteBase) => ({ id: "doc", base: {} }));
    const second = harness.guard().runWrite({ changes: { name: "Mine 2" }, write: secondWrite });

    await act(async () => {
      await Promise.resolve();
    });
    expect(secondWrite).not.toHaveBeenCalled();

    await act(async () => {
      release();
      await Promise.all([first, second]);
    });
    expect(secondWrite).toHaveBeenCalledWith({ name: "after-first" });
  });

  it("opens a conflict on a stale write; Reload takes the live value for that field only", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "My name");
    edit(harness.form(), "price", 12);
    harness.setDocument({ name: "Their name", price: 10 });

    await act(async () => {
      await harness
        .guard()
        .runWrite({ changes: { name: "My name", price: 12 }, write: () => Promise.reject(staleError(["name"])) })
        .catch(() => {});
    });
    expect(harness.guard().conflict).toEqual({ fields: ["name"], current: {} });

    act(() => harness.guard().reload());

    expect(harness.guard().conflict).toBeNull();
    expect(harness.form().state.values.name).toBe("Their name");
    expect(isFieldKeyDirty(harness.form(), "name")).toBe(false);
    expect(harness.form().state.values.price).toBe(12);
    expect(await sentBase(harness.guard(), { name: "Next" })).toEqual({ name: fingerprintValue("Their name") });
  });

  it("Overwrite uses the server's fingerprint of the conflicting value, even before the live row catches up", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "Mine");
    const retryWrite = vi.fn(async (_base: VexWriteBase) => ({ id: "doc", base: {} }));
    const retry = () => harness.guard().runWrite({ changes: { name: "Mine" }, write: retryWrite }).then(() => {});
    await act(async () => {
      await harness
        .guard()
        .runWrite({
          changes: { name: "Mine" },
          write: () =>
            Promise.reject(
              new ConvexError({ code: STALE_WRITE_ERROR_CODE, message: "stale", fields: ["name"], current: { name: "server-fp" } }),
            ),
          retry,
        })
        .catch(() => {});
    });
    await act(() => harness.guard().overwrite());
    expect(retryWrite).toHaveBeenCalledWith({ name: "server-fp" });

  });

  it("Reload on an array field re-renders its rows from the live value and leaves no dirty rows", async () => {
    type TagsDoc = { tags: string[] };
    const formRef: { current: AnyFormApi | undefined } = { current: undefined };
    const guardRef: { current: StaleWriteGuard | undefined } = { current: undefined };
    function Harness(props: { document: TagsDoc }) {
      const form = useForm({ defaultValues: props.document });
      formRef.current = form as AnyFormApi;
      useLiveFieldMerge({ form: form as AnyFormApi, document: props.document, fields: FIELDS, fieldKeys: ["tags"] });
      guardRef.current = useStaleWriteGuard({
        form: form as AnyFormApi,
        document: props.document,
        fieldKeys: ["tags"],
        isViewingVersion: false,
      });
      return (
        <form.Field name="tags" mode="array">
          {(field) => (
            <ul>
              {field.state.value.map((_, index) => (
                <form.Field key={index} name={`tags[${index}]`}>
                  {(item) => <li>{item.state.value}</li>}
                </form.Field>
              ))}
            </ul>
          )}
        </form.Field>
      );
    }
    const view = render(<Harness document={{ tags: ["a", "b"] }} />);
    act(() => formRef.current!.setFieldValue("tags[1]", "mine"));
    view.rerender(<Harness document={{ tags: ["a", "theirs", "c"] }} />);
    await act(async () => {
      await guardRef
        .current!.runWrite({ changes: { tags: ["a", "mine"] }, write: () => Promise.reject(staleError(["tags"])) })
        .catch(() => {});
    });

    act(() => guardRef.current!.reload());

    expect(view.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["a", "theirs", "c"]);
    expect(isFieldKeyDirty(formRef.current!, "tags")).toBe(false);
  });

  it("Overwrite re-runs the failed action with the live value as the conflicting field's base", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    edit(harness.form(), "name", "My name");
    harness.setDocument({ name: "Their name", price: 10 });
    const retryWrite = vi.fn(async (_base: VexWriteBase) => ({ id: "doc", base: {} }));
    const retry = () => harness.guard().runWrite({ changes: { name: "My name" }, write: retryWrite }).then(() => {});

    await act(async () => {
      await harness
        .guard()
        .runWrite({ changes: { name: "My name" }, write: () => Promise.reject(staleError(["name"])), retry })
        .catch(() => {});
    });
    await act(() => harness.guard().overwrite());

    expect(harness.guard().conflict).toBeNull();
    expect(retryWrite).toHaveBeenCalledWith({ name: fingerprintValue("Their name") });
    expect(harness.form().state.values.name).toBe("My name");
  });

  it("while a version is shown, sends every field's base and Reload returns to the live document", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    harness.setViewingVersion(true);
    harness.setDocument({ name: "Theirs", price: 11 });

    expect(await sentBase(harness.guard(), {})).toEqual({
      name: fingerprintValue("Widget"),
      price: fingerprintValue(10),
    });

    await act(async () => {
      await harness
        .guard()
        .runWrite({ changes: {}, write: () => Promise.reject(staleError(["name"])) })
        .catch(() => {});
    });
    act(() => harness.guard().reload());
    expect(harness.onLeaveVersion).toHaveBeenCalledOnce();
  });

  it("leaves other errors to the caller without opening a conflict", async () => {
    const harness = renderGuard({ name: "Widget", price: 10 });
    await act(async () => {
      await expect(
        harness.guard().runWrite({ changes: { name: "x" }, write: () => Promise.reject(new Error("boom")) }),
      ).rejects.toThrow("boom");
    });
    expect(harness.guard().conflict).toBeNull();
  });
});
