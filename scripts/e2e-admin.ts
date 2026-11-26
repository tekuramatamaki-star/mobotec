/**
 * E2E verification for admin auth flow + route-group isolation.
 * Run: npx tsx scripts/_e2e_admin.ts
 *
 * Uses Node's global fetch with manual cookie handling (Node 18+).
 * Base URL from E2E_BASE env or http://localhost:3128.
 */
const base = process.env.E2E_BASE ?? "http://localhost:3128"

let failures = 0
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    console.log(`  PASS  ${name}`)
  } else {
    console.log(`  FAIL  ${name}  ${detail}`)
    failures++
  }
}

async function main() {
  console.log(`=== E2E: ${base} ===`)

  // 1-2. Login page isolated from the admin shell + Persian placeholder.
  const login = await fetch(`${base}/admin/login`, { redirect: "manual" })
  const loginHtml = await login.text()
  check("login status 200", login.status === 200, `got ${login.status}`)
  check("login has NO sidebar", !loginHtml.includes("منوی اصلی"))
  check("login has NO topbar search", !loginHtml.includes("جستجو در پنل"))
  check("login has NO logout button", !loginHtml.includes("خروج"))
  check("login HAS Persian placeholder", loginHtml.includes("نام کاربری یا ایمیل"))
  check("login has NO English placeholder", !loginHtml.includes("email@example.com"))
  check("login HAS heading", loginHtml.includes("ورود به پنل مدیریت"))

  // 3. Unauthenticated /admin -> redirect to /admin/login.
  const unauth = await fetch(`${base}/admin`, { redirect: "manual" })
  check(
    "unauth /admin redirects to login",
    unauth.status >= 300 && unauth.status < 400 &&
      (unauth.headers.get("location") ?? "").includes("/admin/login"),
    `status=${unauth.status} location=${unauth.headers.get("location")}`,
  )

  // 4. Login.
  const loginResp = await fetch(`${base}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailOrUsername: "admin", password: "Mobotec@1405" }),
  })
  check("login API 200", loginResp.status === 200, `got ${loginResp.status}`)
  const setCookie = loginResp.headers.get("set-cookie") ?? ""
  check("session cookie set", setCookie.startsWith("mobotec_admin_session="), setCookie)
  check("cookie is HttpOnly", /HttpOnly/i.test(setCookie))
  check("cookie is SameSite=Lax", /SameSite=Lax/i.test(setCookie))
  const cookie = setCookie.split(";")[0]

  // 5. Authenticated /admin renders WITH the shell.
  const dash = await fetch(`${base}/admin`, {
    headers: { cookie },
    redirect: "manual",
  })
  const dashHtml = await dash.text()
  check("auth /admin 200", dash.status === 200, `got ${dash.status}`)
  check("dashboard HAS sidebar", dashHtml.includes("منوی اصلی"))
  const navCount = (dashHtml.match(/href="\/admin(?:\/|")/g) ?? []).length
  check("dashboard HAS 18 module links", navCount >= 18, `count=${navCount}`)
  check("dashboard HAS topbar search", dashHtml.includes("جستجو در پنل"))
  check("dashboard HAS welcome", dashHtml.includes("خوش آمدید"))
  check("dashboard HAS stat cards", dashHtml.includes("محصولات"))
  check("dashboard HAS logout", dashHtml.includes("خروج"))
  check("dashboard HAS Jalali digits", /[۰-۹]/.test(dashHtml))
  check(
    "dashboard has NO English placeholder leak",
    !dashHtml.includes("email@example.com"),
  )

  // 6. Authenticated visit to /admin/login bounces to /admin.
  const loginBounce = await fetch(`${base}/admin/login`, {
    headers: { cookie },
    redirect: "manual",
  })
  check(
    "auth /admin/login -> /admin",
    loginBounce.status >= 300 && loginBounce.status < 400 &&
      (loginBounce.headers.get("location") ?? "").includes("/admin"),
    `status=${loginBounce.status} location=${loginBounce.headers.get("location")}`,
  )

  // 7. Wrong password rejected (Persian error).
  const bad = await fetch(`${base}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailOrUsername: "admin", password: "wrong-password" }),
  })
  check("bad password 401", bad.status === 401, `got ${bad.status}`)
  const badBody = await bad.text()
  check("bad password Persian error", badBody.includes("اشتباه"))

  // 8. Logout clears session; /admin redirects again.
  const logout = await fetch(`${base}/api/admin/auth/logout`, {
    method: "POST",
    headers: { cookie },
  })
  check("logout 200", logout.status === 200, `got ${logout.status}`)
  const afterLogout = await fetch(`${base}/admin`, {
    headers: { cookie },
    redirect: "manual",
  })
  check(
    "post-logout /admin redirects",
    afterLogout.status >= 300 && afterLogout.status < 400,
    `got ${afterLogout.status}`,
  )

  console.log("")
  if (failures === 0) {
    console.log("ALL CHECKS PASSED")
    process.exit(0)
  }
  console.log(`${failures} CHECK(S) FAILED`)
  process.exit(1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
