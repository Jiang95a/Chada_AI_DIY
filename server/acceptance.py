"""Disposable local MySQL + real Spring Boot + FastAPI acceptance. Never attaches to an existing DB."""

import argparse
import json
import os
import secrets
import shutil
import socket
import statistics
import subprocess as sp
import sys
import tempfile
import time
from contextlib import ExitStack
from datetime import UTC, datetime
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
SQL = ROOT / "docs/sql"
MIGRATIONS = [
    "001_init",
    "002_seed",
    "003_cover_fields",
    "003_seed_fix",
    "004_more_templates",
    "004_projects_cover_columns",
    "005_demo_data",
    "006_feedback",
    "007_wellbeing_privacy",
    "008_wellbeing_templates",
    "009_career_and_referral",
    "010_poster_generation",
    "011_participant_traces",
    "012_insight_agent",
    "013_hide_general_templates",
    "014_demo_wellbeing_activities",
    "015_cleanup_demo_projects",
]


def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_for(proc, check):
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"{Path(proc.args[0]).name} stopped: {proc.returncode}")
        try:
            if check():
                return
        except (OSError, httpx.HTTPError):
            pass
        time.sleep(0.5)
    raise TimeoutError(Path(proc.args[0]).name)


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(12)
        except sp.TimeoutExpired:
            proc.kill()
            proc.wait()


def check(condition, name):
    if not condition:
        raise AssertionError(name)
    print("PASS", name, flush=True)


def run(tmp, live):
    jar = ROOT / "server/target/server-0.1.0.jar"
    if not jar.is_file():
        raise RuntimeError("Build server first: mvnw -DskipTests package")
    ports = set()
    while len(ports) < 3:
        ports.add(port())
    db_port, agent_port, api_port = ports
    password = secrets.token_hex(24)
    sqluser = secrets.token_hex(24)
    db = tmp / "mysql"
    init = tmp / "bootstrap.sql"
    init.write_text(
        f"ALTER USER 'root'@'localhost' IDENTIFIED BY '{password}';\n"
        "CREATE DATABASE campus_diy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n"
        f"CREATE USER 'campus_app'@'127.0.0.1' IDENTIFIED BY '{sqluser}';\n"
        "GRANT SELECT, INSERT, UPDATE, DELETE ON campus_diy.* TO 'campus_app'@'127.0.0.1';\n",
        encoding="ascii",
    )
    opts = tmp / "client.ini"
    opts.write_text(
        f"[client]\nuser=root\npassword={password}\nhost=127.0.0.1\nport={db_port}\nprotocol=TCP\n",
        encoding="ascii",
    )
    daemon = [
        "mysqld",
        "--no-defaults",
        f"--datadir={db}",
        "--innodb-buffer-pool-size=64M",
        "--skip-log-bin",
    ]
    client = [
        "mysql",
        f"--defaults-file={opts}",
        "--default-character-set=utf8mb4",
        "-BN",
        "campus_diy",
    ]

    def sql(q):
        return sp.check_output(
            client + ["-e", q], text=True, encoding="utf8", timeout=10
        ).strip()

    with ExitStack() as stack:

        def launch(cmd, env, cwd, name):
            log = stack.enter_context((tmp / name).open("wb"))
            proc = sp.Popen(cmd, env=env, cwd=cwd, stdout=log, stderr=sp.STDOUT)
            stack.callback(stop, proc)
            return proc

        sp.run(
            daemon + ["--initialize-insecure", "--console"],
            check=True,
            cwd=tmp,
            timeout=120,
        )
        mysql = launch(
            daemon
            + [
                "--console",
                "--bind-address=127.0.0.1",
                f"--port={db_port}",
                "--mysqlx=OFF",
                f"--init-file={init.as_posix()}",
            ],
            os.environ.copy(),
            tmp,
            "mysql.log",
        )

        def ready():
            with socket.create_connection(("127.0.0.1", db_port), 0.5):
                return True

        wait_for(mysql, ready)
        check(
            Path(sql("SELECT @@datadir")).resolve() == db.resolve(),
            "isolated MySQL " + sql("SELECT VERSION()"),
        )

        def shutdown_db():
            try:
                sql("SHUTDOWN")
                mysql.wait(20)
            except (sp.SubprocessError, OSError):
                pass

        stack.callback(shutdown_db)
        for name in MIGRATIONS:
            with (SQL / (name + ".sql")).open("rb") as script:
                result = sp.run(
                    client, check=False, stdin=script, stdout=sp.DEVNULL, timeout=60
                )
                if result.returncode:
                    raise RuntimeError("migration failed: " + name)
        count = sql(
            "SELECT count(*) FROM information_schema.tables WHERE table_schema=database()"
        )
        check(int(count) >= 19, f"{len(MIGRATIONS)} migrations; {count} tables")
        base = f"http://127.0.0.1:{api_port}/api/v1"
        agent_url = f"http://127.0.0.1:{agent_port}"
        http = stack.enter_context(httpx.Client(trust_env=False, timeout=140))
        agent_env = dict(
            os.environ,
            DB_BACKEND="sqlite",
            DB_PATH=str(tmp / "agent.db"),
            PYTHONUTF8="1",
        )
        java_env = dict(
            os.environ,
            DB_HOST="127.0.0.1",
            DB_PORT=str(db_port),
            DB_NAME="campus_diy",
            DB_USER="campus_app",
            DB_PASSWORD=sqluser,
            JWT_SECRET=secrets.token_hex(40),
            SERVER_PORT=str(api_port),
            SERVER_ADDRESS="127.0.0.1",
            AGENT_BASE_URL=agent_url,
        )
        if live:
            sys.path.insert(0, str(ROOT / "agent"))
            from app.core.config import get_settings

            cfg = get_settings()
            if not (cfg.has_key and cfg.base_url and cfg.model_name):
                raise RuntimeError("missing agent/.env LLM configuration")
            java_env.update(
                AI_PROVIDER=cfg.llm_provider,
                AI_BASE_URL=cfg.base_url,
                AI_API_KEY=cfg.llm_api_key,
                AI_MODEL=cfg.model_name,
            )
        else:
            agent_env.update(LLM_API_KEY="", LLM_PROVIDER="deepseek")
            java_env.update(AI_API_KEY="", AI_MODEL="", AI_BASE_URL="", AI_PROVIDER="")
        ai = launch(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(agent_port),
            ],
            agent_env,
            ROOT / "agent",
            "agent.log",
        )
        wait_for(ai, lambda: http.get(agent_url + "/health", timeout=2).is_success)
        jdk = (
            Path(os.environ.get("JAVA_HOME", ""))
            / "bin"
            / ("java.exe" if os.name == "nt" else "java")
        )
        java = launch(
            [str(jdk.resolve()) if jdk.is_file() else "java", "-jar", str(jar)],
            java_env,
            tmp,
            "java.log",
        )
        wait_for(java, lambda: http.get(base + "/health", timeout=2).is_success)
        timings = []

        def hit(method, path, body=None, token=None):
            headers = {"Authorization": "Bearer " + token} if token else {}
            started = time.monotonic()
            response = http.request(method, base + path, headers=headers, json=body)
            elapsed = round((time.monotonic() - started) * 1000)
            if path == "/ai/chat" and response.is_success:
                timings.append(elapsed)
            print(
                method,
                path.split("?")[0],
                response.status_code,
                elapsed,
                "ms",
                flush=True,
            )
            if not response.is_success:
                raise RuntimeError(
                    f"{path} HTTP {response.status_code}, code={response.json().get('error', {}).get('code')}"
                )
            return response.json()["data"]

        def register(role):
            creds = {
                "email": role + secrets.token_hex(6) + "@example.com",
                "password": "Xy9!" + secrets.token_hex(10),
            }
            hit("POST", "/auth/register", {**creds, "displayName": role})
            return hit("POST", "/auth/login", creds)["accessToken"]

        owner = register("organizer")
        student = register("student")
        check(owner != student, "independent organizer and participant logins")
        caps = hit("GET", "/ai/agent/health", token=owner)
        check(
            caps["ok"] and caps.get("configured") == live,
            "Spring to FastAPI; model configured=" + str(live),
        )
        check(
            hit(
                "POST", "/insights/analyze", {"days": 30, "allowQuote": False}, student
            )["status"]
            == "insufficient_data",
            "empty review gate",
        )
        slug = "xy-" + secrets.token_hex(6)
        title = "校园摄影社迎新体验"
        style = {"bg": "", "paddingX": 20, "paddingY": 10, "radius": 0, "align": "left"}
        doc = {
            "title": title,
            "theme": {
                "primary": "#2d5046",
                "accent": "#b88c72",
                "bg": "#faf8f5",
                "text": "#1f3129",
                "radius": 12,
                "fontScale": 1,
                "spacing": 1,
                "buttonStyle": "solid",
                "font": "sans",
            },
            "pages": [
                {
                    "id": "p1",
                    "name": "首页",
                    "role": "home",
                    "bg": "",
                    "blocks": [
                        {
                            "id": "b1",
                            "type": "banner",
                            "props": {
                                "title": title,
                                "subtitle": "校园夜行线",
                                "image": "",
                                "height": 220,
                            },
                            "style": style,
                            "hidden": False,
                        },
                        {
                            "id": "b2",
                            "type": "form",
                            "props": {
                                "title": "报名",
                                "buttonText": "提交",
                                "successHint": "收到",
                                "fields": [
                                    {
                                        "id": "f1",
                                        "label": "场次",
                                        "type": "text",
                                        "required": True,
                                        "placeholder": "",
                                        "options": [],
                                    }
                                ],
                            },
                            "style": style,
                            "hidden": False,
                        },
                    ],
                }
            ],
        }
        project = hit(
            "POST",
            "/projects",
            {"title": title, "activityType": "社团招新", "initialDocument": doc},
            owner,
        )
        pid = project["id"]
        path = "/projects/" + pid
        doc["pages"][0]["blocks"][0]["props"]["subtitle"] = "周五场次"
        hit(
            "PUT",
            path + "/draft",
            {"document": doc, "baseRevision": project.get("draftRevision", 0)},
            owner,
        )
        published = hit(
            "POST", path + "/publish", {"settings": {}, "slug": slug}, owner
        )
        check(published["publicSlug"] == slug, "publish slug")
        url = "/public/activities/" + slug
        page = hit("GET", url)
        check(
            "周五场次" in json.dumps(page, ensure_ascii=False),
            "updated content in published snapshot",
        )
        hit(
            "POST",
            url + "/events",
            {"eventType": "form_started", "pageId": "p1"},
            student,
        )
        consent = hit("POST", url + "/consents", {}, student)
        request = {
            "pageId": "p1",
            "formComponentId": "b2",
            "answers": {"b2:f1": "TEST_SLOT_ONLY"},
            "idempotencyKey": secrets.token_hex(16),
            "privacy": {"consentId": consent["consentId"]},
        }
        first = hit("POST", url + "/submissions", request, student)
        again = hit("POST", url + "/submissions", request, student)
        check(first["submissionId"] == again["submissionId"], "idempotent submission")
        summary = hit("GET", path + "/analytics/summary", token=owner)
        counts = {
            k: summary[k]
            for k in [
                "pageViews",
                "formStarted",
                "submissions",
                "validSubmissions",
                "conversionRate",
            ]
        }
        check(
            summary["pageViews"] >= 1
            and summary["formStarted"] == 1
            and summary["submissions"] == summary["validSubmissions"] == 1,
            str(counts),
        )
        now = int(time.time() * 1000)
        history = [
            {
                "at": now - i * 86400000,
                "kind": "input",
                "tags": ["摄影"],
                "summary": "练习取景",
            }
            for i in (9, 5, 0)
        ]
        hit(
            "PUT",
            "/traces/" + slug,
            {
                "domain": "mental",
                "semester": "测试",
                "summary": "学习摄影",
                "tags": [],
                "history": history,
                "updatedAt": now,
            },
            student,
        )
        check(
            len(hit("GET", "/traces?activityId=" + slug, token=student)["history"])
            == 3,
            "trace readback",
        )
        facts = hit("GET", "/insights/facts?days=30", token=student)
        check(
            facts["activityCount"] >= 1
            and facts["formCount"] == 1
            and len(facts["events"]) >= 3
            and "TEST_SLOT_ONLY" not in json.dumps(facts),
            "review facts "
            + str({k: facts[k] for k in ["activityCount", "formCount", "eventCount"]}),
        )
        check(
            hit("GET", "/insights/facts?days=30", token=owner)["formCount"] == 0,
            "organizer not counted as participant",
        )
        check(
            sql(f"SELECT COUNT(*) FROM form_submissions WHERE project_id='{pid}'")
            == "1"
            and sql(f"SELECT COUNT(*) FROM participant_traces WHERE project_id='{pid}'")
            == "1",
            "MySQL row counts: submission=1, trace=1",
        )
        review = hit(
            "POST", "/insights/analyze", {"days": 30, "allowQuote": False}, student
        )
        print("review status:", review["status"], flush=True)
        check(
            sql(
                "SELECT COUNT(*) FROM insight_runs WHERE status IN ('ok','analysis_error')"
            )
            == "1",
            "review result persisted",
        )
        if live:
            live_checks(hit, owner, review, facts, timings)
        else:
            check(
                review["status"] == "analysis_error",
                "no-key fallback (NOT a live model pass)",
            )
            print("SKIP live generation, panel and AI review: --live not enabled")


def live_checks(hit, owner, review, facts, timings):
    failures = []

    def attempt(name, fn):
        try:
            fn()
        except (
            AssertionError,
            RuntimeError,
            ValueError,
            TypeError,
            KeyError,
            AttributeError,
            httpx.HTTPError,
        ) as exc:
            failures.append(name)
            print("FAIL", name, type(exc).__name__, flush=True)

    def evidence():
        check(
            review["status"] == "ok" and review["insight"]["findings"],
            "AI review findings",
        )
        allowed = {
            (
                datetime.fromtimestamp(e["at"] / 1000, UTC).date().isoformat(),
                e["activityTitle"],
            )
            for e in facts["events"]
        }
        for finding in review["insight"]["findings"]:
            check(
                finding["evidence"]
                and all(
                    not e.get("quote") and (e["at"], e["activityTitle"]) in allowed
                    for e in finding["evidence"]
                ),
                "evidence grounded, no quotes",
            )

    attempt("AI review", evidence)

    def generate(topic):
        message = f"生成{topic}的校园活动页，限额30人，地点为图书馆。只输出 PageDocument JSON，meta.capacity 填数字，meta.place 填地点。包含首页、报名表和成功页。不要添加手机号、学号、身份证或编造日期。"
        reply = hit("POST", "/ai/chat", {"message": message}, owner)
        report = reply["execution"]
        doc = reply.get("document") or json.loads(reply["reply"])
        print("execution", report, flush=True)
        blocks = [b for p in doc["pages"] for b in p["blocks"] if not b.get("hidden")]
        fields = [
            f for b in blocks if b["type"] == "form" for f in b["props"]["fields"]
        ]
        check(
            report["model_calls"] > 0
            and not reply["flags"]
            and fields
            and {"home", "success"} <= {p["role"] for p in doc["pages"]},
            topic + " structure",
        )
        meta = doc["meta"]
        check(
            str(meta["capacity"]) == "30"
            and "图书馆" in meta["place"]
            and not meta.get("startAt")
            and not meta.get("deadline"),
            topic + " facts",
        )
        check(
            not any(word in str(fields) for word in ["手机", "学号", "身份证", "电话"])
            and all(f.get("type") != "tel" for f in fields),
            topic + " privacy",
        )
        hit(
            "POST",
            "/projects",
            {"title": topic, "activityType": "校园活动", "initialDocument": doc},
            owner,
        )

    for topic in ["校园摄影社招新", "校园短片放映", "实习经验分享"]:
        attempt(topic, lambda topic=topic: generate(topic))
    if timings:
        print(
            "generation HTTP ms: samples=",
            timings,
            "median=",
            statistics.median(timings),
            "max=",
            max(timings),
        )

    def collaboration():
        panel = hit(
            "POST",
            "/ai/panel",
            {
                "priority": "privacy",
                "candidates": [
                    {"category": "identity", "affected": 1},
                    {"category": "story", "affected": 2},
                    {"category": "burden", "affected": 1},
                ],
            },
            owner,
        )
        print("panel", panel)
        check(
            set(panel["approved"]) <= set(panel["selected"])
            and set(panel["approved"]) == {0, 1},
            "two-stage privacy review",
        )

    attempt("panel", collaboration)
    check(not failures, "live failures: " + str(failures))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--live",
        action="store_true",
        help="Use the configured agent model for both services. Paid calls may occur.",
    )
    args = parser.parse_args()
    if args.live:
        sys.path.insert(0, str(ROOT / "agent"))
        from app.core.config import get_settings

        if not get_settings().has_key:
            raise SystemExit("SKIP: LLM_API_KEY not configured; no requests sent")
    if not shutil.which("mysqld") or not shutil.which("mysql"):
        raise SystemExit("MySQL 8 binaries must be on PATH")
    with tempfile.TemporaryDirectory(prefix="xy-qa-") as folder:
        run(Path(folder), args.live)
