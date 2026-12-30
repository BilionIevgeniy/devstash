import userEvent from "@testing-library/user-event";
import {
  Suspense,
  use,
  useLayoutEffect,
  useState,
  type ComponentProps,
} from "react";
import { describe, expect, it, vi } from "vitest";

import { act, render, screen } from "../../../../../../test/intl";

// The router of a test: `replace` hands over to the harness, which suspends on
// the answer, so the transition stays pending like a real navigation.
const router = vi.hoisted((): { replace: (href: string) => void } => ({
  replace: () => {},
}));
// The URLs a link would have gone to by itself.
const followed = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: (href: string) => router.replace(href) }),
}));
// next/link needs the app router: here a plain click calls onNavigate, and the
// link is followed unless that prevents it.
vi.mock("next/link", () => ({
  default: ({
    onNavigate,
    children,
    ...props
  }: ComponentProps<"a"> & {
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      {...props}
      onClick={(event) => {
        event.preventDefault();
        let isPrevented = false;
        onNavigate?.({ preventDefault: () => (isPrevented = true) });
        if (!isPrevented) followed(props.href);
      }}
    >
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: false }),
}));

import { FilteredEmpty } from "@/app/(app)/items/[type]/_components/FilteredEmpty";
import { ItemListFilters } from "@/app/(app)/items/[type]/_components/ItemListFilters";
import { ItemListPagination } from "@/app/(app)/items/[type]/_components/ItemListPagination";
import { ItemListViewProvider } from "@/app/(app)/items/[type]/_components/ItemListViewProvider";
import {
  DEFAULT_ITEM_LIST_PARAMS,
  type ItemListParams,
} from "@/features/items/domain/list/list-params";
import { parseItemListParams } from "@/features/items/schemas";

const BASE = "/items/snippets";

function List({ answer }: { answer: Promise<ItemListParams> }) {
  return (
    <ItemListViewProvider basePath={BASE} params={use(answer)}>
      <ItemListFilters tags={["react"]} />
      <FilteredEmpty />
      <ItemListPagination page={1} totalPages={3} />
    </ItemListViewProvider>
  );
}

/** The page with its answers held back; `replaced` lists the URLs asked for. */
async function renderList(params: Partial<ItemListParams>) {
  const replaced: string[] = [];
  const pending: (() => void)[] = [];
  const first = Promise.resolve({ ...DEFAULT_ITEM_LIST_PARAMS, ...params });

  function Page() {
    const [answer, setAnswer] = useState(first);
    useLayoutEffect(() => {
      router.replace = (href) => {
        replaced.push(href);
        const next = Promise.withResolvers<ItemListParams>();
        const query = new URL(href, "http://localhost").searchParams;
        pending.push(() =>
          next.resolve(parseItemListParams(Object.fromEntries(query))),
        );
        setAnswer(next.promise);
      };
    }, []);
    return (
      <Suspense>
        <List answer={answer} />
      </Suspense>
    );
  }

  await act(async () => render(<Page />));
  return {
    user: userEvent.setup(),
    replaced,
    answerAll: () => act(async () => pending.forEach((answer) => answer())),
  };
}

async function choose(
  user: ReturnType<typeof userEvent.setup>,
  control: string,
  option: string,
) {
  await user.click(screen.getByRole("combobox", { name: control }));
  await user.click(await screen.findByRole("option", { name: option }));
}

const hrefOf = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

describe("a choice the server has not answered yet", () => {
  it("is in the links of the pages and of Clear filters", async () => {
    const { user, answerAll } = await renderList({ tag: "react" });
    expect(hrefOf("Page 2")).toBe(`${BASE}?tag=react&page=2`);

    await choose(user, "Sort items", "A-Z");

    expect(hrefOf("Page 2")).toBe(`${BASE}?sort=a-z&tag=react&page=2`);
    expect(hrefOf("Clear filters")).toBe(`${BASE}?sort=a-z`);

    await answerAll();
    expect(hrefOf("Page 2")).toBe(`${BASE}?sort=a-z&tag=react&page=2`);
  });

  it("is kept by the next change: a sort, then a tag", async () => {
    const { user, replaced } = await renderList({});

    await choose(user, "Sort items", "A-Z");
    await choose(user, "Filter by tag", "react");

    expect(replaced).toEqual([
      `${BASE}?sort=a-z`,
      `${BASE}?sort=a-z&tag=react`,
    ]);
  });

  it("does not bring a cleared tag back: Clear filters, then a sort", async () => {
    const { user, replaced } = await renderList({ tag: "react" });

    await user.click(screen.getByRole("link", { name: "Clear filters" }));
    await choose(user, "Sort items", "A-Z");

    expect(replaced).toEqual([BASE, `${BASE}?sort=a-z`]);
    // The change is the only navigation: the link does not go there as well.
    expect(followed).not.toHaveBeenCalled();
  });
});
