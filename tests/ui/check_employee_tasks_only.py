"""Browser-level smoke check for the Employee Tasks-only baseline.

Runs the real Tasks page source in Chromium with an isolated Employee / API fixture.
Database RLS itself remains covered by the separately configured DB integration suite.
"""
from __future__ import annotations

import json
import re
import shutil

from playwright.sync_api import sync_playwright

from browser_harness import TASK, _inline_assets

EMPLOYEE = {
    "user": {"id": "employee-1", "email": "employee@example.test", "fullName": "Employee One"},
    "membership": {
        "id": "membership-employee-1", "role": "employee", "status": "active",
        "jobTitle": "Staff", "department": "Operations", "departmentId": "dept-1",
        "workspace": {"id": "workspace-1", "name": "E2M QA Workspace"},
    },
    "permissions": {"task_management": "view"},
    "departmentPermissions": {},
}


def main() -> int:
    task = dict(TASK)
    task.update({
        "id": "employee-task-1",
        "title": "My assigned task",
        "created_by": "manager-1",
        "assignees": [{
            "user_id": "employee-1", "status": "in_progress",
            "progress": 35, "full_name": "Employee One",
        }],
    })
    html = _inline_assets("tasks")
    html, me_count = re.subn(
        r"const ME = .*?;\n  const ANALYTICS",
        "const ME = " + json.dumps(EMPLOYEE) + ";\n  const ANALYTICS",
        html, count=1, flags=re.S,
    )
    html, task_count = re.subn(
        r"const TASK = .*?;\n  const PEOPLE",
        "const TASK = " + json.dumps(task) + ";\n  const PEOPLE",
        html, count=1, flags=re.S,
    )
    if me_count != 1 or task_count != 1:
        raise RuntimeError("Employee test fixture injection failed; do not treat this run as a pass.")

    options = {"headless": True, "args": ["--no-sandbox"]}
    executable = shutil.which("chromium") or shutil.which("chromium-browser")
    if executable:
        options["executable_path"] = executable

    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**options)
        try:
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.set_content(html, wait_until="domcontentloaded", timeout=15000)
            page.get_by_text("My assigned tasks", exact=True).wait_for(timeout=10000)
            rows = page.locator(".feat-table tbody tr")
            rows.first.wait_for(timeout=10000)
            assert rows.count() == 1, f"Expected one directly assigned task, found {rows.count()}"
            assert "my assigned task" in rows.first.inner_text().lower(), "Directly assigned task is missing"

            nav_text = page.locator("#e2m-sidebar nav").inner_text()
            assert nav_text.strip() == "Tasks", f"Employee navigation is not Tasks-only: {nav_text!r}"
            assert page.locator('button:has-text("New task")').count() == 0, "Employee can see task creation"
            assert page.locator('[data-tab="templates"], button:has-text("Templates")').count() == 0, "Employee can see task templates"
            assert page.locator('[data-tab="recurring"], button:has-text("Recurring")').count() == 0, "Employee can see recurring rules"
            assert page.get_by_text("Your personal task list — only assignments made to you.").count() == 1
            assert not errors, f"Uncaught browser errors: {errors}"
            print("EMPLOYEE_TASKS_ONLY: 9/9 checks passed")
            return 0
        finally:
            browser.close()


if __name__ == "__main__":
    raise SystemExit(main())
