"""Browser-level regression checks for the sequential dark-glass onboarding flow."""
from __future__ import annotations
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from browser_harness import render_page  # noqa: E402


def visible_step(page, selector: str) -> int:
    return page.locator(selector + ':visible').count()


def choose_label_for_input(page, selector: str) -> None:
    page.locator('label').filter(has=page.locator(selector)).first.click()


def check_welcome(browser) -> int:
    checks = 0
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(8000)
    errors = render_page(page, "welcome")
    page.wait_for_timeout(900)
    assert not errors, errors
    assert visible_step(page, '[data-welcome-step]') == 1; checks += 1
    assert page.locator('[data-welcome-step="1"]').get_attribute('aria-hidden') == 'false'; checks += 1
    assert page.locator('.auth-signup-page').evaluate('(e) => getComputedStyle(e).overflowX') == 'clip'; checks += 1

    # Single-select questions advance one-at-a-time with a real entrance animation.
    choose_label_for_input(page, 'input[name="persona"][value="manager"]')
    page.wait_for_timeout(360)
    assert visible_step(page, '[data-welcome-step]') == 1; checks += 1
    assert not page.locator('[data-welcome-step="2"]').is_hidden(); checks += 1
    assert page.locator('[data-welcome-step="2"]').evaluate('(e) => e.classList.contains("is-step-entering")') or page.locator('[data-welcome-step="2"]').evaluate('(e) => getComputedStyle(e).animationName !== "none"'); checks += 1

    choose_label_for_input(page, 'input[name="useCase"][value="company"]')
    page.wait_for_timeout(360)
    assert not page.locator('[data-welcome-step="3"]').is_hidden(); checks += 1
    assert visible_step(page, '[data-welcome-step]') == 1; checks += 1

    choose_label_for_input(page, 'input[name="interests"][value="task_tracking"]')
    choose_label_for_input(page, 'input[name="interests"][value="daily_updates"]')
    page.locator('#welcome-next').click()
    assert not page.locator('[data-welcome-step="4"]').is_hidden(); checks += 1
    page.locator('#welcome-team-size').select_option('11_50')
    page.wait_for_timeout(360)
    assert not page.locator('[data-welcome-step="5"]').is_hidden(); checks += 1
    assert page.locator('#welcome-submit').is_visible(); checks += 1

    # Back navigation preserves the prior answer and reveals only the previous question.
    page.locator('#welcome-back').click()
    assert not page.locator('[data-welcome-step="4"]').is_hidden(); checks += 1
    assert page.locator('#welcome-team-size').input_value() == '11_50'; checks += 1
    page.close()
    return checks


def check_signup(browser) -> int:
    checks = 0
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(8000)
    errors = []
    # The harness normally provides an authenticated mock user. A new visitor must stay on signup.
    # render_page loads the real page; override the auth probe only before it executes.
    from browser_harness import _inline_assets
    html = _inline_assets('signup').replace(
        'E2M.auth.probe(true).then(function (me) {',
        'Promise.resolve(null).then(function (me) {'
    )
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_content(html, wait_until='domcontentloaded', timeout=30000)
    page.wait_for_timeout(300)
    assert not errors, errors
    page.locator('#email').fill('owner@example.test')
    page.locator('[data-signup-next="1"]').click()
    page.locator('#fullName').fill('QA Owner')
    page.locator('#password').fill('SecurePass2026!')
    page.locator('#confirmPassword').fill('SecurePass2026!')
    page.locator('#photo').set_input_files(str(ROOT / 'public/assets/e2m-logo.png'))
    page.locator('[data-signup-next="2"]').click()
    page.locator('#companyName').fill('E2M QA Workspace')
    page.locator('#terms').check()
    page.locator('[data-signup-next="3"]').click()
    page.wait_for_timeout(450)

    assert visible_step(page, '[data-signup-survey-step]') == 1; checks += 1
    assert not page.locator('[data-signup-survey-step="1"]').is_hidden(); checks += 1
    signup_metrics = page.evaluate("""() => ({width: document.documentElement.scrollWidth, viewport: innerWidth, grid: getComputedStyle(document.querySelector('.auth-survey-grid')).display, choice: getComputedStyle(document.querySelector('.auth-survey-choice')).display, inputOpacity: getComputedStyle(document.querySelector('.auth-survey-choice input')).opacity})""")
    assert signup_metrics['width'] <= signup_metrics['viewport']; checks += 1
    assert signup_metrics['grid'] == 'grid' and signup_metrics['choice'] == 'flex' and signup_metrics['inputOpacity'] == '0'; checks += 1
    choose_label_for_input(page, 'input[name="onboardingPersona"][value="manager"]')
    page.wait_for_timeout(360)
    assert not page.locator('[data-signup-survey-step="2"]').is_hidden(); checks += 1
    assert visible_step(page, '[data-signup-survey-step]') == 1; checks += 1

    choose_label_for_input(page, 'input[name="onboardingUseCase"][value="company"]')
    page.wait_for_timeout(360)
    assert not page.locator('[data-signup-survey-step="3"]').is_hidden(); checks += 1
    choose_label_for_input(page, 'input[name="onboardingInterests"][value="task_tracking"]')
    choose_label_for_input(page, 'input[name="onboardingInterests"][value="daily_updates"]')
    page.locator('#signup-survey-next').click()
    assert not page.locator('[data-signup-survey-step="4"]').is_hidden(); checks += 1
    page.locator('#onboardingTeamSize').select_option('11_50')
    page.wait_for_timeout(360)
    assert not page.locator('[data-signup-survey-step="5"]').is_hidden(); checks += 1
    assert page.locator('#signup-submit').is_visible(); checks += 1

    page.locator('#signup-survey-back').click()
    assert not page.locator('[data-signup-survey-step="4"]').is_hidden(); checks += 1
    assert page.locator('#onboardingTeamSize').input_value() == '11_50'; checks += 1
    page.close()
    return checks


def check_reduced_motion(browser) -> int:
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = render_page(page, "welcome", reduced_motion=True)
    page.wait_for_timeout(450)
    assert not errors, errors
    result = page.evaluate("""() => ({card: getComputedStyle(document.querySelector('.auth-welcome-card')).animationName, panel: getComputedStyle(document.querySelector('[data-welcome-step="1"]')).animationName, choiceTransition: getComputedStyle(document.querySelector('.auth-survey-choice')).transitionDuration})""")
    assert result['card'] == 'none' and result['panel'] == 'none'
    assert result['choiceTransition'] == '0s'
    page.close()
    return 2


def check_responsive(browser) -> int:
    checks = 0
    for page_name in ('welcome', 'signup'):
        for width in (320, 360, 390, 768, 1024, 1440):
            page = browser.new_page(viewport={"width": width, "height": 900})
            render_page(page, page_name)
            page.wait_for_timeout(800)
            metrics = page.evaluate('''() => ({viewport: innerWidth, width: document.documentElement.scrollWidth})''')
            assert metrics['width'] <= metrics['viewport'], (page_name, width, metrics)
            checks += 1
            page.close()
    return checks


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite', choices=('welcome', 'signup', 'responsive', 'motion'))
    args = parser.parse_args()
    suites = {
        'welcome': check_welcome,
        'signup': check_signup,
        'responsive': check_responsive,
        'motion': check_reduced_motion,
    }
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path='/usr/bin/chromium')
        try:
            checks = suites[args.suite](browser)
        finally:
            browser.close()
    print(f'PASS: {args.suite} browser checks = {checks}')
