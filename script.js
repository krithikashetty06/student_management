(() => {
    "use strict";

    // -------------------- Utilities --------------------

    function escapeHtml(value) {
        if (value === null || value === undefined) return "";
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getInitials(name) {
        const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return "?";
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function formatDate(isoDate) {
        if (!isoDate) return "—";
        const parsed = new Date(`${isoDate}T00:00:00`);
        if (Number.isNaN(parsed.getTime())) return isoDate;
        return parsed.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    }

    function getTodayIso() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
    }

    function showToast(message, type = "info") {
        const container = document.getElementById("toast-container");
        if (!container) return;

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        toast.setAttribute("role", "status");

        const body = document.createElement("div");
        body.className = "toast-body";
        body.textContent = message;

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "toast-close";
        closeBtn.setAttribute("aria-label", "Dismiss notification");
        closeBtn.innerHTML = "&times;";

        const dismiss = () => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        };

        closeBtn.addEventListener("click", dismiss);
        toast.appendChild(body);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        setTimeout(dismiss, 4200);
    }

    async function apiFetch(url, options = {}) {
        const config = {
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {}),
            },
            ...options,
        };
        const response = await fetch(url, config);
        let data = {};
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
            data = await response.json();
        }
        if (!response.ok) {
            const err = new Error(data.error || `Request failed (${response.status})`);
            err.status = response.status;
            err.errors = data.errors || {};
            throw err;
        }
        return data;
    }

    // -------------------- Sidebar Navigation --------------------

    function initSidebar() {
        const sidebar = document.getElementById("sidebar");
        const overlay = document.getElementById("sidebar-overlay");
        const toggleBtn = document.getElementById("sidebar-toggle-btn");
        const closeBtn = document.getElementById("sidebar-close-btn");

        const openSidebar = () => {
            if (!sidebar || !overlay) return;
            sidebar.classList.add("open");
            overlay.classList.add("active");
        };

        const closeSidebar = () => {
            if (!sidebar || !overlay) return;
            sidebar.classList.remove("open");
            overlay.classList.remove("active");
        };

        if (toggleBtn) toggleBtn.addEventListener("click", openSidebar);
        if (closeBtn) closeBtn.addEventListener("click", closeSidebar);
        if (overlay) overlay.addEventListener("click", closeSidebar);
    }

    // -------------------- Dashboard Page --------------------

    function initDashboardPage() {
        const totalEl = document.getElementById("stat-total-students");
        const activeEl = document.getElementById("stat-active-students");
        const inactiveEl = document.getElementById("stat-inactive-students");
        const coursesEl = document.getElementById("stat-total-courses");
        const activeRateEl = document.getElementById("stat-active-rate");
        const recentTbody = document.getElementById("recent-students-tbody");
        const refreshBtn = document.getElementById("refresh-dashboard-btn");

        async function loadDashboard(showSuccessToast = false) {
            try {
                const data = await apiFetch("/api/dashboard");
                const total = Number(data.total_students || 0);
                const active = Number(data.active_students || 0);
                const inactive = Number(data.inactive_students || 0);
                const courses = Number(data.total_courses || 0);

                if (totalEl) totalEl.textContent = String(total);
                if (activeEl) activeEl.textContent = String(active);
                if (inactiveEl) inactiveEl.textContent = String(inactive);
                if (coursesEl) coursesEl.textContent = String(courses);

                if (activeRateEl) {
                    const pct = total > 0 ? Math.round((active / total) * 100) : 0;
                    activeRateEl.textContent = `${pct}% of total enrollment`;
                }

                if (recentTbody) {
                    const students = data.recent_students || [];
                    if (students.length === 0) {
                        recentTbody.innerHTML = `
                            <tr>
                                <td colspan="6" class="table-empty">
                                    No students found yet. <a href="/students?action=add" style="color: var(--primary); font-weight: 600;">Add your first student</a>.
                                </td>
                            </tr>
                        `;
                    } else {
                        recentTbody.innerHTML = students
                            .map((s) => {
                                const badgeClass = s.status === "Active" ? "status-active" : "status-inactive";
                                return `
                                    <tr>
                                        <td><span class="mono-id">${escapeHtml(s.student_id)}</span></td>
                                        <td>
                                            <div class="student-cell">
                                                <div class="student-avatar">${escapeHtml(getInitials(s.name))}</div>
                                                <div>
                                                    <div class="student-name">${escapeHtml(s.name)}</div>
                                                    <div class="student-sub">${escapeHtml(s.email)}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>${escapeHtml(s.course)}</td>
                                        <td>${escapeHtml(s.semester)}</td>
                                        <td>${escapeHtml(formatDate(s.enrollment_date))}</td>
                                        <td><span class="status-badge ${badgeClass}">${escapeHtml(s.status)}</span></td>
                                    </tr>
                                `;
                            })
                            .join("");
                    }
                }

                if (showSuccessToast) {
                    showToast("Dashboard statistics refreshed.", "info");
                }
            } catch (err) {
                showToast(err.message || "Failed to load dashboard data.", "error");
                if (recentTbody) {
                    recentTbody.innerHTML = `
                        <tr>
                            <td colspan="6" class="table-empty">Unable to load recent students.</td>
                        </tr>
                    `;
                }
            }
        }

        if (refreshBtn) {
            refreshBtn.addEventListener("click", () => loadDashboard(true));
        }

        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) {
                loadDashboard(false);
            }
        });

        loadDashboard(false);
    }

    // -------------------- Students Page --------------------

    function initStudentsPage() {
        const state = {
            search: "",
            course: "",
            semester: "",
            status: "",
            sortBy: "created_at",
            sortOrder: "desc",
            page: 1,
            limit: 6,
            total: 0,
            totalPages: 1,
            editingId: null,
            deletingStudent: null,
        };

        // Controls
        const searchInput = document.getElementById("search-input");
        const filterCourse = document.getElementById("filter-course");
        const filterSemester = document.getElementById("filter-semester");
        const filterStatus = document.getElementById("filter-status");
        const sortSelect = document.getElementById("sort-select");
        const clearFiltersBtn = document.getElementById("clear-filters-btn");
        const exportCsvBtn = document.getElementById("export-csv-btn");
        const openAddBtn = document.getElementById("open-add-modal-btn");
        const sidebarAddLink = document.getElementById("sidebar-add-student");

        const tbody = document.getElementById("students-tbody");
        const paginationSummary = document.getElementById("pagination-summary");
        const paginationControls = document.getElementById("pagination-controls");
        const pageSizeSelect = document.getElementById("page-size-select");

        // Student Modal Elements
        const studentModal = document.getElementById("student-modal");
        const studentModalTitle = document.getElementById("student-modal-title");
        const studentModalSubtitle = document.getElementById("student-modal-subtitle");
        const studentModalClose = document.getElementById("student-modal-close");
        const studentModalCancel = document.getElementById("student-modal-cancel");
        const studentForm = document.getElementById("student-form");
        const studentSubmitBtn = document.getElementById("student-submit-btn");

        const fieldPk = document.getElementById("student-pk");
        const fieldStudentId = document.getElementById("field-student-id");
        const fieldName = document.getElementById("field-name");
        const fieldEmail = document.getElementById("field-email");
        const fieldPhone = document.getElementById("field-phone");
        const fieldGender = document.getElementById("field-gender");
        const fieldDob = document.getElementById("field-dob");
        const fieldCourse = document.getElementById("field-course");
        const fieldSemester = document.getElementById("field-semester");
        const fieldEnrollmentDate = document.getElementById("field-enrollment-date");
        const fieldStatus = document.getElementById("field-status");
        const fieldAddress = document.getElementById("field-address");

        // Delete Modal Elements
        const deleteModal = document.getElementById("delete-modal");
        const deleteStudentName = document.getElementById("delete-student-name");
        const deleteStudentId = document.getElementById("delete-student-id");
        const deleteModalClose = document.getElementById("delete-modal-close");
        const deleteCancelBtn = document.getElementById("delete-cancel-btn");
        const deleteConfirmBtn = document.getElementById("delete-confirm-btn");

        function buildQueryParams(includePagination = true) {
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (state.course) params.set("course", state.course);
            if (state.semester) params.set("semester", state.semester);
            if (state.status) params.set("status", state.status);
            params.set("sort_by", state.sortBy);
            params.set("sort_order", state.sortOrder);
            if (includePagination) {
                params.set("page", String(state.page));
                params.set("limit", String(state.limit));
            }
            return params;
        }

        function populateFilterOptions(filters) {
            if (filters && Array.isArray(filters.courses) && filterCourse) {
                const current = state.course;
                filterCourse.innerHTML = '<option value="">All Courses</option>';
                filters.courses.forEach((course) => {
                    const opt = document.createElement("option");
                    opt.value = course;
                    opt.textContent = course;
                    filterCourse.appendChild(opt);
                });
                filterCourse.value = current;
            }

            if (filters && Array.isArray(filters.semesters) && filterSemester) {
                const current = state.semester;
                filterSemester.innerHTML = '<option value="">All Semesters</option>';
                filters.semesters.forEach((sem) => {
                    const opt = document.createElement("option");
                    opt.value = sem;
                    opt.textContent = sem;
                    filterSemester.appendChild(opt);
                });
                filterSemester.value = current;
            }
        }

        function renderStudentsTable(students) {
            if (!tbody) return;
            if (!students || students.length === 0) {
                const hasFilters = state.search || state.course || state.semester || state.status;
                tbody.innerHTML = `
                    <tr>
                        <td colspan="8" class="table-empty">
                            ${hasFilters
                                ? "No students match your current search or filter criteria."
                                : "No student records available yet. Click 'Add Student' to create one."}
                        </td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = students
                .map((s) => {
                    const badgeClass = s.status === "Active" ? "status-active" : "status-inactive";
                    return `
                        <tr>
                            <td><span class="mono-id">${escapeHtml(s.student_id)}</span></td>
                            <td>
                                <div class="student-cell">
                                    <div class="student-avatar">${escapeHtml(getInitials(s.name))}</div>
                                    <div>
                                        <div class="student-name">${escapeHtml(s.name)}</div>
                                        <div class="student-sub">${escapeHtml(s.gender || "")}${s.enrollment_date ? ` · Enrolled ${escapeHtml(formatDate(s.enrollment_date))}` : ""}</div>
                                    </div>
                                </div>
                            </td>
                            <td>${escapeHtml(s.email)}</td>
                            <td>${escapeHtml(s.phone)}</td>
                            <td>${escapeHtml(s.course)}</td>
                            <td>${escapeHtml(s.semester)}</td>
                            <td><span class="status-badge ${badgeClass}">${escapeHtml(s.status)}</span></td>
                            <td class="text-right">
                                <div class="table-actions">
                                    <button type="button" class="action-btn action-btn-edit" data-action="edit" data-id="${s.id}">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                        </svg>
                                        <span>Edit</span>
                                    </button>
                                    <button type="button" class="action-btn action-btn-delete" data-action="delete" data-id="${s.id}" data-name="${escapeHtml(s.name)}" data-sid="${escapeHtml(s.student_id)}">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <polyline points="3 6 5 6 21 6"></polyline>
                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                        </svg>
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `;
                })
                .join("");
        }

        function renderPagination() {
            if (paginationSummary) {
                if (state.total === 0) {
                    paginationSummary.textContent = "Showing 0 of 0 students";
                } else {
                    const start = (state.page - 1) * state.limit + 1;
                    const end = Math.min(state.page * state.limit, state.total);
                    paginationSummary.textContent = `Showing ${start}–${end} of ${state.total} students`;
                }
            }

            if (!paginationControls) return;
            paginationControls.innerHTML = "";

            const prevBtn = document.createElement("button");
            prevBtn.type = "button";
            prevBtn.className = "page-btn";
            prevBtn.textContent = "Prev";
            prevBtn.disabled = state.page <= 1;
            prevBtn.addEventListener("click", () => {
                if (state.page > 1) {
                    state.page -= 1;
                    fetchStudents();
                }
            });
            paginationControls.appendChild(prevBtn);

            for (let p = 1; p <= state.totalPages; p += 1) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `page-btn${p === state.page ? " active" : ""}`;
                btn.textContent = String(p);
                btn.addEventListener("click", () => {
                    if (p !== state.page) {
                        state.page = p;
                        fetchStudents();
                    }
                });
                paginationControls.appendChild(btn);
            }

            const nextBtn = document.createElement("button");
            nextBtn.type = "button";
            nextBtn.className = "page-btn";
            nextBtn.textContent = "Next";
            nextBtn.disabled = state.page >= state.totalPages;
            nextBtn.addEventListener("click", () => {
                if (state.page < state.totalPages) {
                    state.page += 1;
                    fetchStudents();
                }
            });
            paginationControls.appendChild(nextBtn);
        }

        async function fetchStudents() {
            try {
                const params = buildQueryParams(true);
                const data = await apiFetch(`/api/students?${params.toString()}`);
                state.total = Number(data.total || 0);
                state.page = Number(data.page || 1);
                state.totalPages = Number(data.total_pages || 1);

                populateFilterOptions(data.filters);
                renderStudentsTable(data.students);
                renderPagination();
            } catch (err) {
                showToast(err.message || "Failed to load students.", "error");
                if (tbody) {
                    tbody.innerHTML = `
                        <tr>
                            <td colspan="8" class="table-empty">Unable to load student records.</td>
                        </tr>
                    `;
                }
            }
        }

        // -------------------- Form Validation & Modal --------------------

        function clearFormErrors() {
            studentForm.querySelectorAll(".field-error").forEach((el) => {
                el.textContent = "";
            });
            studentForm.querySelectorAll(".is-invalid").forEach((el) => {
                el.classList.remove("is-invalid");
            });
        }

        function setFieldErrors(errors) {
            clearFormErrors();
            Object.entries(errors || {}).forEach(([field, msg]) => {
                const errSpan = studentForm.querySelector(`.field-error[data-error-for="${field}"]`);
                const inputEl = studentForm.querySelector(`[name="${field}"]`);
                if (errSpan) errSpan.textContent = msg;
                if (inputEl) inputEl.classList.add("is-invalid");
            });
        }

        function ensureSelectOption(selectEl, value) {
            if (!selectEl || !value) return;
            const exists = Array.from(selectEl.options).some((opt) => opt.value === value);
            if (!exists) {
                const opt = document.createElement("option");
                opt.value = value;
                opt.textContent = value;
                selectEl.appendChild(opt);
            }
        }

        function openAddModal() {
            state.editingId = null;
            studentForm.reset();
            clearFormErrors();
            fieldPk.value = "";
            fieldStudentId.value = "Auto-generated on save";
            fieldStatus.value = "Active";
            fieldEnrollmentDate.value = getTodayIso();

            studentModalTitle.textContent = "Add New Student";
            studentModalSubtitle.textContent = "Enter student details below. Student ID is generated automatically.";
            studentSubmitBtn.textContent = "Add Student";

            studentModal.hidden = false;
            fieldName.focus();
        }

        async function openEditModal(studentPk) {
            try {
                const data = await apiFetch(`/api/students/${studentPk}`);
                const s = data.student;
                state.editingId = s.id;

                studentForm.reset();
                clearFormErrors();

                fieldPk.value = String(s.id);
                fieldStudentId.value = s.student_id || "";
                fieldName.value = s.name || "";
                fieldEmail.value = s.email || "";
                fieldPhone.value = s.phone || "";
                fieldGender.value = s.gender || "";
                fieldDob.value = s.dob || "";

                ensureSelectOption(fieldCourse, s.course);
                fieldCourse.value = s.course || "";

                ensureSelectOption(fieldSemester, s.semester);
                fieldSemester.value = s.semester || "";

                fieldEnrollmentDate.value = s.enrollment_date || "";
                fieldStatus.value = s.status || "Active";
                fieldAddress.value = s.address || "";

                studentModalTitle.textContent = `Edit Student — ${s.student_id}`;
                studentModalSubtitle.textContent = "Update the student record and save changes.";
                studentSubmitBtn.textContent = "Update Student";

                studentModal.hidden = false;
                fieldName.focus();
            } catch (err) {
                showToast(err.message || "Could not load student details.", "error");
            }
        }

        function closeStudentModal() {
            studentModal.hidden = true;
            state.editingId = null;
            clearFormErrors();
        }

        function validateStudentForm() {
            const errors = {};
            const name = fieldName.value.trim();
            const email = fieldEmail.value.trim();
            const phone = fieldPhone.value.trim();
            const gender = fieldGender.value.trim();
            const dob = fieldDob.value.trim();
            const course = fieldCourse.value.trim();
            const semester = fieldSemester.value.trim();
            const enrollmentDate = fieldEnrollmentDate.value.trim();
            const status = fieldStatus.value.trim();
            const address = fieldAddress.value.trim();

            if (!name || name.length < 2) {
                errors.name = "Full name must be at least 2 characters.";
            }

            if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
                errors.email = "Please enter a valid email address.";
            }

            const digits = phone.replace(/\D/g, "");
            if (!phone) {
                errors.phone = "Phone number is required.";
            } else if (!/^[+\d\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
                errors.phone = "Phone number must contain 7 to 15 digits.";
            }

            if (!gender) {
                errors.gender = "Please select a gender.";
            }

            if (!dob) {
                errors.dob = "Date of birth is required.";
            } else if (dob > getTodayIso()) {
                errors.dob = "Date of birth cannot be in the future.";
            }

            if (!course) {
                errors.course = "Please select a course.";
            }

            if (!semester) {
                errors.semester = "Please select a semester.";
            }

            if (!enrollmentDate) {
                errors.enrollment_date = "Enrollment date is required.";
            }

            if (!status) {
                errors.status = "Status is required.";
            }

            if (address.length > 300) {
                errors.address = "Address cannot exceed 300 characters.";
            }

            if (Object.keys(errors).length > 0) {
                setFieldErrors(errors);
                return null;
            }

            return {
                name,
                email,
                phone,
                gender,
                dob,
                course,
                semester,
                enrollment_date: enrollmentDate,
                status,
                address,
            };
        }

        studentForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            clearFormErrors();

            const payload = validateStudentForm();
            if (!payload) {
                showToast("Please fix the highlighted form errors.", "error");
                return;
            }

            const isEditing = Boolean(state.editingId);
            const url = isEditing ? `/api/students/${state.editingId}` : "/api/students";
            const method = isEditing ? "PUT" : "POST";

            studentSubmitBtn.disabled = true;
            studentSubmitBtn.textContent = isEditing ? "Updating..." : "Saving...";

            try {
                const res = await apiFetch(url, {
                    method,
                    body: JSON.stringify(payload),
                });
                closeStudentModal();
                showToast(res.message || "Student saved successfully.", "success");
                if (!isEditing) {
                    state.page = 1;
                }
                await fetchStudents();
            } catch (err) {
                if (err.errors && Object.keys(err.errors).length > 0) {
                    setFieldErrors(err.errors);
                }
                showToast(err.message || "Unable to save student record.", "error");
            } finally {
                studentSubmitBtn.disabled = false;
                studentSubmitBtn.textContent = isEditing ? "Update Student" : "Add Student";
            }
        });

        // -------------------- Delete Modal --------------------

        function openDeleteModal(studentPk, name, sid) {
            state.deletingStudent = { id: studentPk, name, sid };
            deleteStudentName.textContent = name;
            deleteStudentId.textContent = sid;
            deleteModal.hidden = false;
        }

        function closeDeleteModal() {
            deleteModal.hidden = true;
            state.deletingStudent = null;
        }

        deleteConfirmBtn.addEventListener("click", async () => {
            if (!state.deletingStudent) return;
            const targetId = state.deletingStudent.id;
            deleteConfirmBtn.disabled = true;
            deleteConfirmBtn.textContent = "Deleting...";

            try {
                const res = await apiFetch(`/api/students/${targetId}`, { method: "DELETE" });
                closeDeleteModal();
                showToast(res.message || "Student deleted.", "success");
                await fetchStudents();
            } catch (err) {
                showToast(err.message || "Failed to delete student.", "error");
            } finally {
                deleteConfirmBtn.disabled = false;
                deleteConfirmBtn.textContent = "Delete Student";
            }
        });

        // -------------------- Event Bindings --------------------

        if (openAddBtn) {
            openAddBtn.addEventListener("click", openAddModal);
        }

        if (sidebarAddLink) {
            sidebarAddLink.addEventListener("click", (e) => {
                e.preventDefault();
                const sidebar = document.getElementById("sidebar");
                const overlay = document.getElementById("sidebar-overlay");
                if (sidebar) sidebar.classList.remove("open");
                if (overlay) overlay.classList.remove("active");
                openAddModal();
            });
        }

        if (studentModalClose) studentModalClose.addEventListener("click", closeStudentModal);
        if (studentModalCancel) studentModalCancel.addEventListener("click", closeStudentModal);
        if (studentModal) {
            studentModal.addEventListener("click", (e) => {
                if (e.target === studentModal) closeStudentModal();
            });
        }

        if (deleteModalClose) deleteModalClose.addEventListener("click", closeDeleteModal);
        if (deleteCancelBtn) deleteCancelBtn.addEventListener("click", closeDeleteModal);
        if (deleteModal) {
            deleteModal.addEventListener("click", (e) => {
                if (e.target === deleteModal) closeDeleteModal();
            });
        }

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                if (!studentModal.hidden) closeStudentModal();
                if (!deleteModal.hidden) closeDeleteModal();
            }
        });

        // Delegated Edit / Delete actions on table
        if (tbody) {
            tbody.addEventListener("click", (e) => {
                const btn = e.target.closest("button[data-action]");
                if (!btn) return;
                const action = btn.getAttribute("data-action");
                const id = Number(btn.getAttribute("data-id"));
                if (action === "edit") {
                    openEditModal(id);
                } else if (action === "delete") {
                    const name = btn.getAttribute("data-name") || "this student";
                    const sid = btn.getAttribute("data-sid") || "";
                    openDeleteModal(id, name, sid);
                }
            });
        }

        // Search (debounced)
        let searchTimer = null;
        if (searchInput) {
            searchInput.addEventListener("input", () => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    state.search = searchInput.value.trim();
                    state.page = 1;
                    fetchStudents();
                }, 250);
            });
        }

        if (filterCourse) {
            filterCourse.addEventListener("change", () => {
                state.course = filterCourse.value;
                state.page = 1;
                fetchStudents();
            });
        }

        if (filterSemester) {
            filterSemester.addEventListener("change", () => {
                state.semester = filterSemester.value;
                state.page = 1;
                fetchStudents();
            });
        }

        if (filterStatus) {
            filterStatus.addEventListener("change", () => {
                state.status = filterStatus.value;
                state.page = 1;
                fetchStudents();
            });
        }

        if (sortSelect) {
            sortSelect.addEventListener("change", () => {
                const [sortBy, sortOrder] = sortSelect.value.split(":");
                state.sortBy = sortBy || "created_at";
                state.sortOrder = sortOrder || "desc";
                state.page = 1;
                fetchStudents();
            });
        }

        document.querySelectorAll(".th-sort-btn[data-sort]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const col = btn.getAttribute("data-sort");
                if (state.sortBy === col) {
                    state.sortOrder = state.sortOrder === "asc" ? "desc" : "asc";
                } else {
                    state.sortBy = col;
                    state.sortOrder = "asc";
                }
                const combined = `${state.sortBy}:${state.sortOrder}`;
                if (sortSelect && Array.from(sortSelect.options).some((o) => o.value === combined)) {
                    sortSelect.value = combined;
                }
                state.page = 1;
                fetchStudents();
            });
        });

        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener("click", () => {
                state.search = "";
                state.course = "";
                state.semester = "";
                state.status = "";
                state.sortBy = "created_at";
                state.sortOrder = "desc";
                state.page = 1;

                if (searchInput) searchInput.value = "";
                if (filterCourse) filterCourse.value = "";
                if (filterSemester) filterSemester.value = "";
                if (filterStatus) filterStatus.value = "";
                if (sortSelect) sortSelect.value = "created_at:desc";

                fetchStudents();
                showToast("Filters cleared.", "info");
            });
        }

        if (pageSizeSelect) {
            pageSizeSelect.addEventListener("change", () => {
                state.limit = Number(pageSizeSelect.value) || 6;
                state.page = 1;
                fetchStudents();
            });
        }

        if (exportCsvBtn) {
            exportCsvBtn.addEventListener("click", () => {
                const params = buildQueryParams(false);
                window.location.href = `/api/students/export?${params.toString()}`;
                showToast("Exporting student records to CSV...", "success");
            });
        }

        // Initial load + handle ?action=add from Dashboard or Sidebar
        fetchStudents();
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get("action") === "add") {
            openAddModal();
            window.history.replaceState({}, "", "/students");
        }
    }

    // -------------------- Bootstrap --------------------

    document.addEventListener("DOMContentLoaded", () => {
        initSidebar();
        const page = document.body.getAttribute("data-page");
        if (page === "dashboard") {
            initDashboardPage();
        } else if (page === "students") {
            initStudentsPage();
        }
    });
})();
