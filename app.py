import csv
import io
import os
import re
import sqlite3
from datetime import date, datetime
from flask import Flask, Response, g, jsonify, render_template_string, request, send_from_directory

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "students.db")

app = Flask(__name__, template_folder=BASE_DIR)

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_ALLOWED_REGEX = re.compile(r"^[+\d\s().-]+$")
VALID_GENDERS = {"Male", "Female", "Other"}
VALID_STATUSES = {"Active", "Inactive"}
SORT_COLUMNS = {
    "name": "LOWER(name)",
    "enrollment_date": "enrollment_date",
    "student_id": "student_id",
    "created_at": "created_at",
}

DEFAULT_COURSES = [
    "Computer Science",
    "Data Science",
    "Information Technology",
    "Business Administration",
    "Electrical Engineering",
    "Mechanical Engineering",
    "Psychology",
    "Biotechnology",
]

DEFAULT_SEMESTERS = [f"Semester {i}" for i in range(1, 9)]

SAMPLE_STUDENTS = [
    (
        "STU-0001",
        "Aarav Sharma",
        "aarav.sharma@university.edu",
        "+1 (555) 234-5671",
        "Male",
        "2003-04-12",
        "Computer Science",
        "Semester 6",
        "420 Oakwood Ave, Austin, TX",
        "2024-08-19",
        "Active",
        "2026-11-15 09:00:00",
    ),
    (
        "STU-0002",
        "Sophia Martinez",
        "sophia.martinez@university.edu",
        "+1 (555) 345-6782",
        "Female",
        "2004-01-25",
        "Data Science",
        "Semester 4",
        "118 Maple Street, Seattle, WA",
        "2025-01-13",
        "Active",
        "2026-11-16 10:15:00",
    ),
    (
        "STU-0003",
        "Liam O'Connor",
        "liam.oconnor@university.edu",
        "+1 (555) 456-7893",
        "Male",
        "2002-09-08",
        "Business Administration",
        "Semester 7",
        "895 Cedar Lane, Boston, MA",
        "2023-09-04",
        "Active",
        "2026-11-17 11:30:00",
    ),
    (
        "STU-0004",
        "Priya Nair",
        "priya.nair@university.edu",
        "+1 (555) 567-8904",
        "Female",
        "2004-06-19",
        "Information Technology",
        "Semester 3",
        "74 Pinecrest Dr, San Jose, CA",
        "2025-08-25",
        "Active",
        "2026-11-18 14:20:00",
    ),
    (
        "STU-0005",
        "Noah Kim",
        "noah.kim@university.edu",
        "+1 (555) 678-9015",
        "Male",
        "2003-11-02",
        "Electrical Engineering",
        "Semester 5",
        "302 Birch Rd, Chicago, IL",
        "2024-08-21",
        "Inactive",
        "2026-11-19 08:45:00",
    ),
    (
        "STU-0006",
        "Emma Johnson",
        "emma.johnson@university.edu",
        "+1 (555) 789-0126",
        "Female",
        "2005-02-14",
        "Computer Science",
        "Semester 2",
        "560 Elm Court, Denver, CO",
        "2026-01-12",
        "Active",
        "2026-11-20 16:05:00",
    ),
    (
        "STU-0007",
        "Lucas Rossi",
        "lucas.rossi@university.edu",
        "+1 (555) 890-1237",
        "Male",
        "2002-07-30",
        "Mechanical Engineering",
        "Semester 8",
        "19 Harbor View, Miami, FL",
        "2023-01-16",
        "Inactive",
        "2026-11-21 13:10:00",
    ),
    (
        "STU-0008",
        "Maya Patel",
        "maya.patel@university.edu",
        "+1 (555) 901-2348",
        "Female",
        "2004-10-05",
        "Biotechnology",
        "Semester 4",
        "215 Willow Way, Raleigh, NC",
        "2025-01-15",
        "Active",
        "2026-11-22 15:40:00",
    ),
    (
        "STU-0009",
        "Ethan Brooks",
        "ethan.brooks@university.edu",
        "+1 (555) 012-3459",
        "Male",
        "2005-05-22",
        "Data Science",
        "Semester 1",
        "640 Summit Blvd, Atlanta, GA",
        "2026-08-24",
        "Active",
        "2026-11-23 11:00:00",
    ),
    (
        "STU-0010",
        "Chloe Chen",
        "chloe.chen@university.edu",
        "+1 (555) 123-4560",
        "Female",
        "2003-12-17",
        "Psychology",
        "Semester 6",
        "901 Lakeview Terrace, Portland, OR",
        "2024-01-18",
        "Active",
        "2026-11-24 17:25:00",
    ),
]


def get_db():
    """Return a per-request SQLite connection with row factory enabled."""
    if "db" not in g:
        conn = sqlite3.connect(DATABASE)
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(exception=None):
    """Close the per-request SQLite connection."""
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db():
    """Initialize SQLite schema and insert sample students when empty."""
    conn = sqlite3.connect(DATABASE)
    try:
        conn.row_factory = sqlite3.Row
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id TEXT UNIQUE,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT,
                gender TEXT,
                dob TEXT,
                course TEXT,
                semester TEXT,
                address TEXT,
                enrollment_date TEXT,
                status TEXT DEFAULT 'Active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        if count == 0:
            conn.executemany(
                """
                INSERT INTO students (
                    student_id, name, email, phone, gender, dob,
                    course, semester, address, enrollment_date, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                SAMPLE_STUDENTS,
            )
        conn.commit()
    finally:
        conn.close()


def generate_student_id(conn):
    """Generate the next unique STU-XXXX identifier."""
    rows = conn.execute("SELECT student_id FROM students WHERE student_id LIKE 'STU-%'").fetchall()
    max_num = 0
    for row in rows:
        sid = row["student_id"] or ""
        suffix = sid.replace("STU-", "", 1)
        if suffix.isdigit():
            max_num = max(max_num, int(suffix))
    if max_num == 0:
        max_id = conn.execute("SELECT COALESCE(MAX(id), 0) FROM students").fetchone()[0]
        max_num = int(max_id)
    candidate_num = max_num + 1
    while True:
        candidate = f"STU-{candidate_num:04d}"
        exists = conn.execute(
            "SELECT 1 FROM students WHERE student_id = ?", (candidate,)
        ).fetchone()
        if not exists:
            return candidate
        candidate_num += 1


def row_to_dict(row):
    """Convert a sqlite3.Row to a JSON-serializable dict."""
    return {
        "id": row["id"],
        "student_id": row["student_id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row["phone"] or "",
        "gender": row["gender"] or "",
        "dob": row["dob"] or "",
        "course": row["course"] or "",
        "semester": row["semester"] or "",
        "address": row["address"] or "",
        "enrollment_date": row["enrollment_date"] or "",
        "status": row["status"] or "Active",
        "created_at": row["created_at"] or "",
    }


def parse_iso_date(value):
    """Parse YYYY-MM-DD date string or return None."""
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def validate_student_payload(payload):
    """Validate and sanitize incoming JSON payload for create/update."""
    if not isinstance(payload, dict):
        return None, {"_form": "Invalid JSON request body."}

    errors = {}
    name = str(payload.get("name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    phone = str(payload.get("phone", "")).strip()
    gender = str(payload.get("gender", "")).strip()
    dob = str(payload.get("dob", "")).strip()
    course = str(payload.get("course", "")).strip()
    semester = str(payload.get("semester", "")).strip()
    address = str(payload.get("address", "")).strip()
    enrollment_date = str(payload.get("enrollment_date", "")).strip()
    status = str(payload.get("status", "Active")).strip() or "Active"

    if not name or len(name) < 2 or len(name) > 100:
        errors["name"] = "Full name must be between 2 and 100 characters."

    if not email or len(email) > 150 or not EMAIL_REGEX.match(email):
        errors["email"] = "Please enter a valid email address."

    digits_only = re.sub(r"\D", "", phone)
    if not phone:
        errors["phone"] = "Phone number is required."
    elif not PHONE_ALLOWED_REGEX.match(phone) or len(digits_only) < 7 or len(digits_only) > 15:
        errors["phone"] = "Phone number must contain 7 to 15 digits."

    if gender not in VALID_GENDERS:
        errors["gender"] = "Gender must be Male, Female, or Other."

    parsed_dob = parse_iso_date(dob)
    if not dob or parsed_dob is None:
        errors["dob"] = "Please provide a valid date of birth (YYYY-MM-DD)."
    elif parsed_dob > date.today():
        errors["dob"] = "Date of birth cannot be in the future."

    if not course or len(course) > 100:
        errors["course"] = "Course / Department is required."

    if not semester or len(semester) > 50:
        errors["semester"] = "Semester is required."

    if len(address) > 300:
        errors["address"] = "Address cannot exceed 300 characters."

    parsed_enroll = parse_iso_date(enrollment_date)
    if not enrollment_date or parsed_enroll is None:
        errors["enrollment_date"] = "Please provide a valid enrollment date (YYYY-MM-DD)."

    if status not in VALID_STATUSES:
        errors["status"] = "Status must be Active or Inactive."

    if errors:
        return None, errors

    return {
        "name": name,
        "email": email,
        "phone": phone,
        "gender": gender,
        "dob": dob,
        "course": course,
        "semester": semester,
        "address": address,
        "enrollment_date": enrollment_date,
        "status": status,
    }, None


def build_student_query(args):
    """Build parameterized WHERE and ORDER BY clauses from query arguments."""
    search = (args.get("search") or "").strip()
    course = (args.get("course") or "").strip()
    semester = (args.get("semester") or "").strip()
    status = (args.get("status") or "").strip()
    sort_by = (args.get("sort_by") or "created_at").strip()
    sort_order = (args.get("sort_order") or "desc").strip().lower()

    conditions = []
    params = []

    if search:
        like_term = f"%{search}%"
        conditions.append(
            "(student_id LIKE ? OR name LIKE ? OR email LIKE ? OR phone LIKE ?)"
        )
        params.extend([like_term, like_term, like_term, like_term])

    if course:
        conditions.append("course = ?")
        params.append(course)

    if semester:
        conditions.append("semester = ?")
        params.append(semester)

    if status:
        conditions.append("status = ?")
        params.append(status)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    sort_col = SORT_COLUMNS.get(sort_by, "created_at")
    order_dir = "ASC" if sort_order == "asc" else "DESC"
    order_clause = f"ORDER BY {sort_col} {order_dir}, id DESC"

    return where_clause, order_clause, params


def render_page(filename, **context):
    """Read an HTML file from the project root and render it with Jinja2."""
    file_path = os.path.join(BASE_DIR, filename)
    with open(file_path, "r", encoding="utf-8") as f:
        template_source = f.read()
    return render_template_string(template_source, **context)


# -------------------- Page & Static Asset Routes --------------------


@app.route("/", methods=["GET"])
def dashboard_page():
    return render_page("index.html", active_page="dashboard", page_title="Dashboard")


@app.route("/students", methods=["GET"])
def students_page():
    return render_page("student.html", active_page="students", page_title="Students")


@app.route("/style.css", methods=["GET"])
def serve_css():
    return send_from_directory(BASE_DIR, "style.css", mimetype="text/css")


@app.route("/script.js", methods=["GET"])
def serve_js():
    return send_from_directory(BASE_DIR, "script.js", mimetype="application/javascript")


# -------------------- API Routes --------------------


@app.route("/api/dashboard", methods=["GET"])
def get_dashboard_stats():
    conn = get_db()
    stats = conn.execute(
        """
        SELECT
            COUNT(*) AS total_students,
            COALESCE(SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END), 0) AS active_students,
            COALESCE(SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END), 0) AS inactive_students,
            COUNT(DISTINCT CASE WHEN TRIM(COALESCE(course, '')) != '' THEN course END) AS total_courses
        FROM students
        """
    ).fetchone()

    recent_rows = conn.execute(
        """
        SELECT * FROM students
        ORDER BY datetime(created_at) DESC, id DESC
        LIMIT 6
        """
    ).fetchall()

    course_rows = conn.execute(
        """
        SELECT course, COUNT(*) AS count
        FROM students
        WHERE TRIM(COALESCE(course, '')) != ''
        GROUP BY course
        ORDER BY count DESC, course ASC
        """
    ).fetchall()

    return jsonify(
        {
            "total_students": stats["total_students"],
            "active_students": stats["active_students"],
            "inactive_students": stats["inactive_students"],
            "total_courses": stats["total_courses"],
            "recent_students": [row_to_dict(r) for r in recent_rows],
            "course_breakdown": [
                {"course": r["course"], "count": r["count"]} for r in course_rows
            ],
        }
    )


@app.route("/api/students", methods=["GET"])
def list_students():
    conn = get_db()
    where_clause, order_clause, params = build_student_query(request.args)

    total = conn.execute(
        f"SELECT COUNT(*) FROM students {where_clause}", params
    ).fetchone()[0]

    page_arg = request.args.get("page")
    limit_arg = request.args.get("limit")

    if page_arg is not None or limit_arg is not None:
        try:
            page = max(1, int(page_arg or 1))
            limit = max(1, min(100, int(limit_arg or 6)))
        except ValueError:
            return jsonify({"error": "Invalid pagination parameters."}), 400

        total_pages = max(1, (total + limit - 1) // limit)
        if page > total_pages:
            page = total_pages
        offset = (page - 1) * limit

        rows = conn.execute(
            f"SELECT * FROM students {where_clause} {order_clause} LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()
    else:
        page = 1
        limit = total or 1
        total_pages = 1
        rows = conn.execute(
            f"SELECT * FROM students {where_clause} {order_clause}", params
        ).fetchall()

    db_courses = [
        r["course"]
        for r in conn.execute(
            "SELECT DISTINCT course FROM students WHERE TRIM(COALESCE(course, '')) != '' ORDER BY course ASC"
        ).fetchall()
    ]
    courses = sorted(set(DEFAULT_COURSES) | set(db_courses))

    db_semesters = [
        r["semester"]
        for r in conn.execute(
            "SELECT DISTINCT semester FROM students WHERE TRIM(COALESCE(semester, '')) != '' ORDER BY semester ASC"
        ).fetchall()
    ]
    semesters = list(DEFAULT_SEMESTERS)
    for sem in db_semesters:
        if sem not in semesters:
            semesters.append(sem)

    return jsonify(
        {
            "students": [row_to_dict(r) for r in rows],
            "total": total,
            "page": page,
            "limit": limit,
            "total_pages": total_pages,
            "filters": {
                "courses": courses,
                "semesters": semesters,
            },
        }
    )


@app.route("/api/students", methods=["POST"])
def create_student():
    payload = request.get_json(silent=True)
    cleaned, errors = validate_student_payload(payload)
    if errors:
        first_msg = next(iter(errors.values()))
        return jsonify({"error": first_msg, "errors": errors}), 400

    conn = get_db()
    existing_email = conn.execute(
        "SELECT id FROM students WHERE LOWER(email) = LOWER(?)",
        (cleaned["email"],),
    ).fetchone()
    if existing_email:
        return (
            jsonify(
                {
                    "error": "A student with this email address already exists.",
                    "errors": {"email": "Email address is already registered."},
                }
            ),
            409,
        )

    student_id = generate_student_id(conn)
    try:
        cursor = conn.execute(
            """
            INSERT INTO students (
                student_id, name, email, phone, gender, dob,
                course, semester, address, enrollment_date, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                student_id,
                cleaned["name"],
                cleaned["email"],
                cleaned["phone"],
                cleaned["gender"],
                cleaned["dob"],
                cleaned["course"],
                cleaned["semester"],
                cleaned["address"],
                cleaned["enrollment_date"],
                cleaned["status"],
            ),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.rollback()
        return (
            jsonify(
                {
                    "error": "A student with this email or ID already exists.",
                    "errors": {"email": "Email address is already registered."},
                }
            ),
            409,
        )

    new_row = conn.execute(
        "SELECT * FROM students WHERE id = ?", (cursor.lastrowid,)
    ).fetchone()
    return (
        jsonify(
            {
                "message": "Student added successfully.",
                "student": row_to_dict(new_row),
            }
        ),
        201,
    )


@app.route("/api/students/<int:student_pk>", methods=["GET"])
def get_student(student_pk):
    conn = get_db()
    row = conn.execute("SELECT * FROM students WHERE id = ?", (student_pk,)).fetchone()
    if not row:
        return jsonify({"error": "Student not found."}), 404
    return jsonify({"student": row_to_dict(row)})


@app.route("/api/students/<int:student_pk>", methods=["PUT"])
def update_student(student_pk):
    conn = get_db()
    existing = conn.execute(
        "SELECT * FROM students WHERE id = ?", (student_pk,)
    ).fetchone()
    if not existing:
        return jsonify({"error": "Student not found."}), 404

    payload = request.get_json(silent=True)
    cleaned, errors = validate_student_payload(payload)
    if errors:
        first_msg = next(iter(errors.values()))
        return jsonify({"error": first_msg, "errors": errors}), 400

    duplicate_email = conn.execute(
        "SELECT id FROM students WHERE LOWER(email) = LOWER(?) AND id != ?",
        (cleaned["email"], student_pk),
    ).fetchone()
    if duplicate_email:
        return (
            jsonify(
                {
                    "error": "Another student with this email address already exists.",
                    "errors": {"email": "Email address is already registered."},
                }
            ),
            409,
        )

    try:
        conn.execute(
            """
            UPDATE students
            SET name = ?, email = ?, phone = ?, gender = ?, dob = ?,
                course = ?, semester = ?, address = ?, enrollment_date = ?, status = ?
            WHERE id = ?
            """,
            (
                cleaned["name"],
                cleaned["email"],
                cleaned["phone"],
                cleaned["gender"],
                cleaned["dob"],
                cleaned["course"],
                cleaned["semester"],
                cleaned["address"],
                cleaned["enrollment_date"],
                cleaned["status"],
                student_pk,
            ),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.rollback()
        return (
            jsonify(
                {
                    "error": "Another student with this email address already exists.",
                    "errors": {"email": "Email address is already registered."},
                }
            ),
            409,
        )

    updated = conn.execute(
        "SELECT * FROM students WHERE id = ?", (student_pk,)
    ).fetchone()
    return jsonify(
        {
            "message": "Student updated successfully.",
            "student": row_to_dict(updated),
        }
    )


@app.route("/api/students/<int:student_pk>", methods=["DELETE"])
def delete_student(student_pk):
    conn = get_db()
    existing = conn.execute(
        "SELECT * FROM students WHERE id = ?", (student_pk,)
    ).fetchone()
    if not existing:
        return jsonify({"error": "Student not found."}), 404

    conn.execute("DELETE FROM students WHERE id = ?", (student_pk,))
    conn.commit()
    return jsonify(
        {
            "message": f"Student {existing['name']} ({existing['student_id']}) deleted successfully.",
            "deleted_id": student_pk,
        }
    )


@app.route("/api/students/export", methods=["GET"])
def export_students_csv():
    conn = get_db()
    where_clause, order_clause, params = build_student_query(request.args)
    rows = conn.execute(
        f"SELECT * FROM students {where_clause} {order_clause}", params
    ).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Student ID",
            "Full Name",
            "Email",
            "Phone",
            "Gender",
            "Date of Birth",
            "Course",
            "Semester",
            "Address",
            "Enrollment Date",
            "Status",
            "Created At",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row["student_id"],
                row["name"],
                row["email"],
                row["phone"] or "",
                row["gender"] or "",
                row["dob"] or "",
                row["course"] or "",
                row["semester"] or "",
                row["address"] or "",
                row["enrollment_date"] or "",
                row["status"] or "",
                row["created_at"] or "",
            ]
        )

    csv_content = "\ufeff" + output.getvalue()
    filename = f"students_export_{date.today().isoformat()}.csv"
    return Response(
        csv_content,
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@app.errorhandler(404)
def handle_404(err):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Requested API endpoint was not found."}), 404
    return render_page("index.html", active_page="dashboard", page_title="Dashboard"), 404


@app.errorhandler(500)
def handle_500(err):
    if request.path.startswith("/api/"):
        return jsonify({"error": "An unexpected server error occurred."}), 500
    return "Internal Server Error", 500


init_db()

if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
