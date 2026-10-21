import { randomUUID } from "node:crypto";

import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";

import { expectNoViolations } from "./support/a11y";
import { setLocaleCookie, signIn } from "./support/auth";
import {
  changeTask,
  dayInZone,
  getTask,
  removeParticipant,
  seedTasks,
} from "./support/tasks";
import { addMember, isoDay, seedTrip } from "./support/trips";
import { createUser, type TestUser } from "./support/users";

const TEXT = {
  en: {
    tasks: "Tasks",
    newTask: "New task",
    mine: "Mine",
    completed: "Completed",
    overdue: "Overdue",
    complete: (title: string) => `Mark “${title}” as completed`,
    reopen: (title: string) => `Mark “${title}” as not completed`,
    title: "Title",
    notes: "Notes",
    dueDate: "Due date",
    assignee: "Assigned to",
    save: "Save",
    cancel: "Cancel",
    deleteTask: "Delete task",
    unassigned: "Unassigned",
    dueToday: "Due today",
    overdueLabel: "Overdue ·",
    dueOn: "Due ",
    empty: "No tasks yet",
    mineEmpty: "Nothing assigned to you",
    allDone: "All done",
    deletedElsewhere: "Someone else deleted this task",
    notParticipant: "That person is no longer part of this trip.",
    formerParticipant: "Someone who left the trip",
    accessEnded: "You no longer have access to that trip.",
    notFound: "This trip isn't available",
    summary: "4 open tasks · 1 overdue",
  },
  he: {
    tasks: "משימות",
    newTask: "משימה חדשה",
    mine: "שלי",
    completed: "הושלמו",
    overdue: "באיחור",
    complete: (title: string) => `סימון „${title}” כהושלמה`,
    reopen: (title: string) => `סימון „${title}” כלא הושלמה`,
    title: "כותרת",
    notes: "הערות",
    dueDate: "תאריך יעד",
    assignee: "באחריות",
    save: "שמירה",
    cancel: "ביטול",
    deleteTask: "מחיקת המשימה",
    unassigned: "לא משויכת",
    dueToday: "להיום",
    overdueLabel: "באיחור ·",
    dueOn: "עד ",
    empty: "אין עדיין משימות",
    mineEmpty: "אין משימות באחריותך",
    allDone: "הכול בוצע",
    deletedElsewhere: "מישהו אחר מחק את המשימה",
    notParticipant: "האדם הזה כבר לא משתתף בטיול. צריך לבחור מישהו אחר.",
    formerParticipant: "מישהו שעזב את הטיול",
    accessEnded: "כבר אין לך גישה לטיול הזה.",
    notFound: "הטיול הזה לא זמין",
    summary: "4 משימות פתוחות · אחת באיחור",
  },
} as const;
type Locale = keyof typeof TEXT;

/** Changes made in another browser arrive through Realtime and a refetch. */
const LIVE = { timeout: 15_000 };

const unique = (name: string) => `${name} ${randomUUID().slice(0, 6)}`;
const tasksPath = (tripId: string) => `/trips/${tripId}/tasks`;
const sheet = (page: Page) => page.getByRole("dialog");
const confirmDialog = (page: Page) => page.getByRole("alertdialog");
/** The row button that opens a task (its name starts with the title). */
const row = (page: Page, title: string) =>
  page.locator("[data-task-open]", { hasText: title });
const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** A second, independent browser (its own cookies and storage), signed in. */
async function secondBrowser(
  browser: Browser,
  user: TestUser,
  locale: Locale,
  options: { timezoneId?: string } = {},
) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: test.info().project.use.viewport ?? undefined,
    ...options,
  });
  const page = await context.newPage();
  await setLocaleCookie(page, locale);
  await signIn(page, user);
  return { context, page };
}

/** An Owner and an Editor with a shared trip (the trip's time zone is UTC). */
async function sharedTrip(locale: Locale, prefix: string) {
  const owner = await createUser({
    prefix: `${prefix}-owner`,
    displayName: "Maya Cohen",
    locale,
  });
  const editor = await createUser({
    prefix: `${prefix}-editor`,
    displayName: "Daniel Levi",
    locale,
  });
  const tripId = await seedTrip(owner.id, {
    name: unique("Galilee Spring Hike"),
  });
  await addMember(tripId, editor.id);
  return { owner, editor, tripId };
}

async function openSheet(page: Page, title: string) {
  await row(page, title).click();
  await expect(sheet(page)).toBeVisible();
  return sheet(page);
}

const field = (dialog: Locator, name: string) =>
  dialog.getByRole("textbox", { name, exact: true });

for (const locale of ["en", "he"] as const) {
  const text = TEXT[locale];

  test.describe(`tasks (${locale})`, () => {
    test.beforeEach(async ({ page }) => {
      await setLocaleCookie(page, locale);
    });

    test("two participants see each other's tasks live; Mine assigns new tasks to me", async ({
      page,
      browser,
    }) => {
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "tk-live");
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));
      await expect(page.getByText(text.empty)).toBeVisible();
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(tasksPath(tripId));

      // Quick add: Enter saves, the field empties and keeps focus for the next one.
      const quickAdd = page.getByRole("textbox", { name: text.newTask });
      await quickAdd.fill("Book the campsite at Nahal Kziv");
      await quickAdd.press("Enter");
      await expect(row(page, "Book the campsite")).toBeVisible();
      await expect(quickAdd).toHaveValue("");
      await expect(quickAdd).toBeFocused();
      await expect(row(other.page, "Book the campsite")).toBeVisible(LIVE);

      // Completion is optimistic for the one who ticks it and live for the other.
      await other.page
        .getByRole("checkbox", {
          name: text.complete("Book the campsite at Nahal Kziv"),
        })
        .click();
      await expect(
        other.page.getByRole("button", {
          name: new RegExp(`^${text.completed}\\s*1`),
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("checkbox", {
          name: text.complete("Book the campsite at Nahal Kziv"),
        }),
      ).toHaveCount(0, LIVE);
      await expect(
        page.getByRole("button", {
          name: new RegExp(`^${text.completed}\\s*1`),
        }),
      ).toBeVisible();

      // Mine: a quick add here is assigned to me, and others see my name on it.
      await page
        .getByRole("button", { name: new RegExp(`^${text.mine}`) })
        .click();
      await expect(
        page.getByRole("button", { name: new RegExp(`^${text.mine}`) }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(page).toHaveURL(/\?view=mine$/);
      await quickAdd.fill("Buy gas canisters");
      await quickAdd.press("Enter");
      await expect(row(page, "Buy gas canisters")).toBeVisible();
      await expect(row(other.page, "Buy gas canisters")).toContainText(
        "Maya Cohen",
        LIVE,
      );
      await other.page
        .getByRole("button", { name: new RegExp(`^${text.mine}`) })
        .click();
      await expect(other.page.getByText(text.mineEmpty)).toBeVisible();
      await expectNoViolations(page, "Mine view with a task");
      await expectNoViolations(other.page, "empty Mine view");
      await other.context.close();
    });

    test("different fields edited at once are both kept; the same field ends with the last save", async ({
      page,
      browser,
    }) => {
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "tk-lww");
      const ids = await seedTasks(tripId, [
        {
          title: "Rent a camping stove",
          description: "Two burners, with a windscreen.",
          dueDate: isoDay(10),
          assigneeId: editor.id,
        },
      ]);
      const taskId = ids["Rent a camping stove"];
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(tasksPath(tripId));

      // A stale sheet: the Editor's browser has not received the Owner's change yet
      // (its task refetches are blocked; saving still goes through the server).
      // Its save sends only the due date, so the Owner's new notes survive.
      await other.page.route("**/rest/v1/tasks?**", (route) => route.abort());
      const staleMine = await openSheet(page, "Rent a camping stove");
      const staleTheirs = await openSheet(other.page, "Rent a camping stove");
      await field(staleMine, text.notes).fill("Two burners and a windscreen.");
      await staleMine.getByRole("button", { name: text.save }).click();
      await expect(staleMine).toBeHidden();
      await expect
        .poll(async () => (await getTask(taskId))?.description)
        .toBe("Two burners and a windscreen.");
      await staleTheirs.getByLabel(text.dueDate).fill(isoDay(8));
      await staleTheirs.getByRole("button", { name: text.save }).click();
      await expect(staleTheirs).toBeHidden();
      await other.page.unroute("**/rest/v1/tasks?**");
      expect(await getTask(taskId)).toMatchObject({
        title: "Rent a camping stove",
        description: "Two burners and a windscreen.",
        due_date: isoDay(8),
        assignee_id: editor.id,
      });
      await other.page.reload();

      // Different fields: the Owner retitles while the Editor moves the due date.
      const mine = await openSheet(page, "Rent a camping stove");
      const theirs = await openSheet(other.page, "Rent a camping stove");
      await field(mine, text.title).fill("Rent a two-burner camping stove");
      await theirs.getByLabel(text.dueDate).fill(isoDay(5));
      await mine.getByRole("button", { name: text.save }).click();
      await expect(mine).toBeHidden();
      // The Editor's open sheet follows the field they did not touch …
      await expect(field(theirs, text.title)).toHaveValue(
        "Rent a two-burner camping stove",
        LIVE,
      );
      // … and keeps the one they did.
      await expect(theirs.getByLabel(text.dueDate)).toHaveValue(isoDay(5));
      await theirs.getByRole("button", { name: text.save }).click();
      await expect(theirs).toBeHidden();
      expect(await getTask(taskId)).toMatchObject({
        title: "Rent a two-burner camping stove",
        due_date: isoDay(5),
        description: "Two burners and a windscreen.",
        assignee_id: editor.id,
      });

      // The same field: the last save wins, with no lock and no conflict dialog.
      const mine2 = await openSheet(page, "Rent a two-burner camping stove");
      const theirs2 = await openSheet(
        other.page,
        "Rent a two-burner camping stove",
      );
      await field(mine2, text.title).fill("Stove from Maya");
      await field(theirs2, text.title).fill("Stove from Daniel");
      await mine2.getByRole("button", { name: text.save }).click();
      await expect(mine2).toBeHidden();
      await expect
        .poll(async () => (await getTask(taskId))?.title)
        .toBe("Stove from Maya");
      // The Editor's typing is never replaced under them.
      await expect(field(theirs2, text.title)).toHaveValue("Stove from Daniel");
      await theirs2.getByRole("button", { name: text.save }).click();
      await expect(theirs2).toBeHidden();
      await expect(row(page, "Stove from Daniel")).toBeVisible(LIVE);
      await expect(confirmDialog(page)).toHaveCount(0);
      await expect(confirmDialog(other.page)).toHaveCount(0);
      expect(await getTask(taskId)).toMatchObject({
        title: "Stove from Daniel",
        due_date: isoDay(5),
        description: "Two burners and a windscreen.",
        assignee_id: editor.id,
      });
      await other.context.close();
    });

    test("completing a task while someone edits its title and due date keeps every change", async ({
      page,
      browser,
    }) => {
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "tk-done");
      const ids = await seedTasks(tripId, [
        { title: "Print the trail map", dueDate: isoDay(7) },
      ]);
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(tasksPath(tripId));

      const mine = await openSheet(page, "Print the trail map");
      await field(mine, text.title).fill("Print two copies of the trail map");
      await mine.getByLabel(text.dueDate).fill(isoDay(3));
      await other.page
        .getByRole("checkbox", { name: text.complete("Print the trail map") })
        .click();
      // The status the Owner did not touch follows live in their open sheet.
      await expect
        .poll(async () => (await getTask(ids["Print the trail map"]))?.status)
        .toBe("completed");
      await expect(
        mine.locator('input[type="radio"][value="completed"]'),
      ).toBeChecked(LIVE);
      await mine.getByRole("button", { name: text.save }).click();
      await expect(mine).toBeHidden();

      expect(await getTask(ids["Print the trail map"])).toMatchObject({
        title: "Print two copies of the trail map",
        due_date: isoDay(3),
        status: "completed",
      });
      await other.context.close();
    });

    test("a task deleted while its sheet is open elsewhere cannot be saved, and the text is kept", async ({
      page,
      browser,
    }) => {
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "tk-gone");
      const ids = await seedTasks(tripId, [
        { title: "Pick up the rental car", description: "Before noon." },
      ]);
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(tasksPath(tripId));

      const mine = await openSheet(page, "Pick up the rental car");
      await field(mine, text.notes).fill("Before noon. Ask for a roof rack.");
      const theirs = await openSheet(other.page, "Pick up the rental car");
      await theirs.getByRole("button", { name: text.deleteTask }).click();
      await confirmDialog(other.page)
        .getByRole("button", { name: text.deleteTask })
        .click();
      await expect(theirs).toBeHidden();

      await expect(mine.getByText(text.deletedElsewhere)).toBeVisible(LIVE);
      await expect(
        mine.getByRole("button", { name: text.save }),
      ).toBeDisabled();
      await expect(field(mine, text.notes)).toHaveValue(
        "Before noon. Ask for a roof rack.",
      );
      expect(await getTask(ids["Pick up the rental car"])).toBeNull();
      await expectNoViolations(page, "sheet of a deleted task");
      await page.keyboard.press("Escape");
      await expect(row(page, "Pick up the rental car")).toHaveCount(0);
      await other.context.close();
    });

    test("removing participants: their tasks become unassigned live, a pending assignment fails, and their open screen closes", async ({
      page,
      browser,
    }) => {
      test.slow();
      const { owner, editor, tripId } = await sharedTrip(locale, "tk-remove");
      const leaver = await createUser({
        prefix: "tk-remove-leaver",
        displayName: "Noa Ben-David",
        locale,
      });
      await addMember(tripId, leaver.id);
      await seedTasks(tripId, [
        { title: "Bring the cooler", assigneeId: leaver.id },
        { title: "Buy ice" },
      ]);
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));
      const other = await secondBrowser(browser, editor, locale);
      await other.page.goto(tasksPath(tripId));
      await expect(row(other.page, "Bring the cooler")).toContainText(
        "Noa Ben-David",
      );

      // The Owner is assigning a task to Noa when Noa is removed.
      const mine = await openSheet(page, "Buy ice");
      await mine
        .getByLabel(text.assignee)
        .selectOption({ label: "Noa Ben-David" });
      await removeParticipant(owner, tripId, leaver.id);

      await expect(row(other.page, "Bring the cooler")).toContainText(
        text.unassigned,
        LIVE,
      );
      await expect(
        mine.getByRole("option", { name: text.formerParticipant }),
      ).toHaveCount(1, LIVE);
      await mine.getByRole("button", { name: text.save }).click();
      await expect(mine.getByText(text.notParticipant)).toBeVisible();
      await expect(row(page, "Buy ice")).toContainText(text.unassigned);

      // The Editor, viewing Tasks, is removed too: they are sent away at once.
      await removeParticipant(owner, tripId, editor.id);
      await expect(other.page).toHaveURL(/\/$/, LIVE);
      await expect(other.page.getByText(text.accessEnded)).toBeVisible();
      await other.page.goto(tasksPath(tripId));
      await expect(other.page.getByText(text.notFound)).toBeVisible();
      await other.context.close();
    });

    test("overdue and due soon follow the trip's time zone, not the device's", async ({
      page,
      browser,
    }) => {
      test.slow();
      // Kiritimati is UTC+14: its "today" is ahead of every device zone.
      const zone = "Pacific/Kiritimati";
      const owner = await createUser({
        prefix: "tk-zone",
        displayName: "Maya Cohen",
        locale,
      });
      const tripId = await seedTrip(owner.id, {
        name: unique("Line Islands"),
        timezone: zone,
      });
      await seedTasks(tripId, [
        { title: "Renew the passports", dueDate: dayInZone(zone, -1) },
        { title: "Exchange currency", dueDate: dayInZone(zone, 0) },
        { title: "Pack the sunscreen", dueDate: dayInZone(zone, 2) },
        { title: "Book the snorkel tour", dueDate: dayInZone(zone, 5) },
        {
          title: "Send the flight details",
          dueDate: dayInZone(zone, -3),
          status: "completed",
        },
      ]);

      // The same answers from a device 25 hours behind (Pago Pago, UTC−11).
      await signIn(page, owner);
      const far = await secondBrowser(browser, owner, locale, {
        timezoneId: "Pacific/Pago_Pago",
      });
      for (const view of [page, far.page]) {
        await view.goto(tasksPath(tripId));
        await expect(view.getByText(text.summary)).toBeVisible();
        const overdue = view.getByRole("region", { name: text.overdue });
        await expect(overdue.locator("[data-task-open]")).toHaveCount(1);
        await expect(row(view, "Renew the passports")).toContainText(
          text.overdueLabel,
        );
        await expect(row(view, "Exchange currency")).toContainText(
          text.dueToday,
        );
        await expect(row(view, "Pack the sunscreen")).toContainText(text.dueOn);
        // A completed task is never overdue.
        await expect(row(view, "Send the flight details")).toBeHidden();
      }
      await expectNoViolations(page, "due states");
      await far.context.close();
    });

    test("keyboard: completing, opening, closing and deleting keep focus in place; long content fits", async ({
      page,
    }) => {
      test.slow();
      const owner = await createUser({
        prefix: "tk-keys",
        displayName: "Maya Cohen",
        locale,
      });
      const tripId = await seedTrip(owner.id, {
        name: unique("Keyboard Trip"),
      });
      const longTitle = "Confirm every reservation detail with the guesthouse "
        .repeat(4)
        .slice(0, 200)
        .trim();
      await seedTasks(tripId, [
        { title: "Alpha task", dueDate: isoDay(1) },
        { title: "Beta task", dueDate: isoDay(2) },
        { title: "Gamma task", dueDate: isoDay(3) },
        {
          title: longTitle,
          description: "Remember the late check-in code. ".repeat(60).trim(),
        },
      ]);
      await signIn(page, owner);
      await page.goto(tasksPath(tripId));

      // Long titles wrap on every phone size; nothing scrolls sideways.
      for (const width of [320, 375]) {
        await page.setViewportSize({ width, height: 700 });
        expect(await horizontalOverflow(page), `${width}px`).toBe(0);
      }
      await page.setViewportSize(test.info().project.use.viewport!);

      // Space completes; focus moves to the next task instead of being lost.
      await page
        .getByRole("checkbox", { name: text.complete("Alpha task") })
        .focus();
      await page.keyboard.press("Space");
      await expect(
        page.getByRole("checkbox", { name: text.complete("Beta task") }),
      ).toBeFocused();

      // Enter opens the sheet; Escape closes it and returns to the row.
      await row(page, "Beta task").focus();
      await page.keyboard.press("Enter");
      await expect(sheet(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(row(page, "Beta task")).toBeFocused();

      // A long description stays inside the sheet.
      const long = await openSheet(page, longTitle.slice(0, 40));
      expect(await horizontalOverflow(page)).toBe(0);
      await expectNoViolations(page, "sheet with long content");

      // Delete: Cancel returns to the Delete button; after deleting, focus lands
      // on the list's heading, since the row is gone.
      const deleteButton = long.getByRole("button", { name: text.deleteTask });
      await deleteButton.click();
      await expect(confirmDialog(page)).toBeVisible();
      await expectNoViolations(page, "delete confirmation");
      await page.keyboard.press("Escape");
      await expect(deleteButton).toBeFocused();
      await deleteButton.click();
      await confirmDialog(page)
        .getByRole("button", { name: text.deleteTask })
        .click();
      await expect(sheet(page)).toBeHidden();
      await expect(
        page.getByRole("heading", { name: text.tasks, level: 2 }),
      ).toBeFocused();

      // Finish everything: the "All done" state.
      for (const title of ["Beta task", "Gamma task"]) {
        await page
          .getByRole("checkbox", { name: text.complete(title) })
          .click();
      }
      await expect(page.getByText(text.allDone)).toBeVisible();
      await expectNoViolations(page, "all done");
    });
  });
}

test.describe("tasks: connectivity", () => {
  test("after being offline, the task list catches up without a reload", async ({
    page,
    context,
  }) => {
    const owner = await createUser({ prefix: "tk-net" });
    const tripId = await seedTrip(owner.id, { name: unique("Patchy Signal") });
    const ids = await seedTasks(tripId, [{ title: "Check the tire pressure" }]);
    await signIn(page, owner);
    await page.goto(tasksPath(tripId));
    await expect(row(page, "Check the tire pressure")).toBeVisible();

    await context.setOffline(true);
    await seedTasks(tripId, [{ title: "Fill the water jugs" }]);
    await changeTask(ids["Check the tire pressure"], { status: "completed" });
    await context.setOffline(false);

    await expect(row(page, "Fill the water jugs")).toBeVisible(LIVE);
    await expect(
      page.getByRole("checkbox", {
        name: "Mark “Check the tire pressure” as completed",
      }),
    ).toHaveCount(0, LIVE);
  });
});
