# YYZ Data Matrix E-Learning Platform — Complete User Manual

**Platform:** YYZ Data Matrix Inc (`https://yyzdm.ca`)  
**Release:** `v1.3.1`  
**Lead Instructor:** Rauf Anwar (MBA, CMA, CPA, PMP, Microsoft PL-300 Certified)

---

## Table of Contents
1. [Platform Overview & Navigation](#1-platform-overview--navigation)
2. [Creating an Account & Completing Your Profile](#2-creating-an-account--completing-your-profile)
3. [Exploring Courses & Power BI Curriculum](#3-exploring-courses--power-bi-curriculum)
4. [Power BI Shortcuts Guide & Data Model Checklist](#4-power-bi-shortcuts-guide--data-model-checklist)
5. [Pricing & Enrolling via Stripe Checkout](#5-pricing--enrolling-via-stripe-checkout)
6. [Student Portal: Assignments, Capstone Projects, Schedule, Grades & Certificates](#6-student-portal-assignments-capstone-projects-schedule-grades--certificates)
7. [Joining Live Video Classes (Mini-Player & Picture-in-Picture)](#7-joining-live-video-classes-mini-player--picture-in-picture)
8. [Support Chat, Notifications & Accessibility](#8-support-chat-notifications--accessibility)
9. [Admin & Instructor Control Panel (`/admin`)](#9-admin--instructor-control-panel-admin)

---

## 1. Platform Overview & Navigation

The **YYZ Data Matrix** platform provides project-based Business Intelligence training across **Microsoft Power BI** (6 full modules) along with upcoming tracks in **SQL**, **MS Access**, and **Advanced Excel**.

![Home Page — Light Mode](screenshots/01-home-hero.png)

### Top Navigation Bar & Theme Toggle
- **Primary Links:** `Home` (`/`), `About Us` (`/about`), `Courses` (`/courses`), `Pricing` (`/pricing`), and `Start Learning` CTA.
- **Dark / Light Theme:** Click the sun/moon icon in the header to toggle between **Dark Mode** and **Light Mode** (`localStorage` remembers your preference).
- **Accessibility Widget:** Click the floating bottom-left accessibility button on any page to toggle **Large Text**, **High Contrast**, **Dyslexia-Friendly Font**, **Highlight Links**, or **Greyscale**.

![Home Page — Dark Mode](screenshots/02-home-light-mode.png)

### About, Contact & Support Pages
- **About Us (`/about`):** Outlines the platform's project-first approach and instructor credentials.
- **Contact Us (`/contact`):** Lets prospective and current students send direct inquiries (stored in Firestore and surfaced in the Admin Panel's *Form Submissions* tab).

![About Page](screenshots/07-about.png)

![Contact Us Page](screenshots/08-contact.png)

---

## 2. Creating an Account & Completing Your Profile

### Signing In or Signing Up (`/signin`, `/signup`)
1. Click **Sign In** in the top-right header (or **Sign up** from `/signin`).
2. Choose **Sign in with Google** (one-click OAuth popup) or sign in with **Email & Password**.

![Sign In Page](screenshots/09-signin.png)

### Profile Onboarding (`/profile`)
- New accounts are automatically redirected to `/profile` after signing in to complete required details:
  - **First Name** & **Last Name** *(required)*
  - **Date of Birth** *(required)*
  - **Contact Phone** *(international selector, defaults to Canada `CA`)*
  - **Category** *(required: `Student` or `Professional`)*
  - **Company & Position** *(optional fields shown when `Professional` is selected)*
- Click **Save Profile** to finish onboarding and unlock course enrollment.

---

## 3. Exploring Courses & Power BI Curriculum

Navigate to **Courses** (`/courses`) to browse available tracks via the top tabs (**Power BI**, **SQL**, **MS Access**, **Excel**). Logged-in students also see **My Schedule** and **My Grades** tabs.

![Power BI Course Header](screenshots/03-courses-powerbi.png)

### Inside the Power BI Track
- **Course Overview & Demo:** Includes ratings summary, **Watch Free Demo** video (`/videos/powerbi-demo.mp4`), **Sample Projects** (`Historical Sales Report.pdf`, `Efficiency Report.pdf`), and the **Power BI Suite Process Flow** diagram.
- **6 Expandable Modules:** Click any module header to expand its topics and learning outcomes:
  1. **Module 1:** Power Query & Data Cleaning (ETL)
  2. **Module 2:** Power Pivot, DAX, and Data Analytics
  3. **Module 3:** Data Visualization & Storytelling
  4. **Module 4:** Data Modeling and Optimization
  5. **Module 5:** Power BI Service & Publishing
  6. **Module 6:** From Raw Data to Executive Dashboards

---

## 4. Power BI Shortcuts Guide & Data Model Checklist

Scroll down past Module 6 (or click **Shortcuts & Checklist** in the Power BI header) to open the interactive **Power BI, Power Query & DAX Shortcuts Guide** (`#shortcut-playbook`).

![Power BI Shortcuts Guide](screenshots/04-courses-shortcuts.png)

- **Category Tabs:** Switch between **Power BI Desktop (28)**, **Power Query (27)**, **DAX Formulas (15)**, **Data Model Checklist (6 stages)**, and **All Shortcuts (70)**.
- **Instant Search:** Type any key or topic (e.g., `Ctrl + M`, `bookmark`, `RLS`, `merge`) to search across all shortcut groups and checklist items simultaneously.
- **One-Click Copy:** Hover any shortcut row and click the copy icon to copy the key combination and description to your clipboard.
- **6-Stage Data Model Startup Checklist:** Click the **Data Model Checklist** tab for a structured checklist covering *Data Collection & Import*, *Data Loading & Refresh*, *Data Cleansing & Transformation*, *Data Modeling*, *Data Security & Optimization*, and *Documentation & Version Control*.

![Data Model Startup Checklist](screenshots/05-courses-checklist.png)

---

## 5. Pricing & Enrolling via Stripe Checkout

Open **Pricing** (`/pricing`) to compare and subscribe to either the **Full Course Bundle** or **Individual Modules** across two tiers:
- **Self-Paced Video:** Full lifetime access to recorded video lectures, downloadable datasets, and certificate of completion.
- **Live Coaching:** Includes live instructor-led coaching sessions, real-time Q&A, resume/portfolio guidance, plus full self-paced video access.

![Pricing Page](screenshots/06-pricing.png)

### Checkout Flow
1. Click **Enroll** on your chosen bundle or module (you will be prompted to sign in first if not logged in).
2. Review the summary in the **Payment Modal** and continue to **Stripe Checkout**.
3. Upon completing payment, Stripe redirects back to `/courses?payment=success&...`, which automatically records your subscription and grants immediate access to that module/course.

---

## 6. Student Portal: Assignments, Capstone Projects, Schedule, Grades & Certificates

Once subscribed (individually or via an admin-assigned **Class Cohort**), expanding modules on `/courses` unlocks student resources:

### Enrolled Practice Assignments
- **Module 1 (`Power Query & Data Cleaning (ETL)`):** Displays downloadable `Assignment No 01.07.zip` and `Assignment No 01.10.xlsx`–`01.18.xlsx` workbooks.
- **Module 2 (`Power Pivot, DAX, and Data Analytics`):** Displays `DAX Assignment.xlsx`.

### Capstone Projects Explorer (Windows Explorer View)
- Any module with files under `public/docs/Projects/Power BI/Module N/...` displays an interactive **Capstone Projects** browser for subscribed students, cohort members, completed students, and admins:
  - **Left Navigation Pane:** Expandable folder tree.
  - **Toolbar:** Back, Forward, Up-one-level buttons, clickable breadcrumb address bar, and live file search within the current folder.
  - **Details List:** Shows **Name**, **Type**, and **Size**; clicking a local file downloads it, while external Google Drive / OneDrive `.url` shortcuts open in a new tab.

### My Schedule (`/courses#myschedule`)
- View upcoming individual or class cohort sessions on the interactive **Month / Week / Day** calendar.
- Click any future date (or empty time slot) to request a coaching session, or click an existing event to view details, join its meeting link, or cancel.

### My Grades, Certificates & Reviews (`/courses#mygrades`)
- Once an instructor marks a module or full course **Completed** and posts a grade:
  - Module headers display green **Completed** and amber **Grade: `<letter>` (`<score>%`)** badges, plus a **Rate Module / Leave a Review** button.
  - The **My Grades** tab displays your completed assessment count, average percentage, overall letter standing, and instructor feedback.
  - Click **Certificate** on any graded item to open your **Certificate of Achievement** modal and click **Print / Save PDF**.

---

## 7. Joining Live Video Classes (Mini-Player & Picture-in-Picture)

When an instructor starts a live classroom for your course, module, cohort, or 1-on-1 session:
1. A pulsing **Join Live Class** banner (`GlobalLiveBanner`) appears across the top of the site, and an alert arrives in the notification bell.
2. Clicking **Join Live Class** opens the embedded LiveKit classroom (`/live-class/:roomId`).
3. **Multitasking Without Dropping:**
   - Navigating to other pages inside the website (e.g., `/courses` to download an assignment) docks the active video call into a floating **bottom-left mini-player** with an **Expand** button.
   - Switching to another browser tab or opening **Power BI Desktop / Excel** keeps audio and video connected (`adaptiveStream: false`, `disconnectOnPageLeave: false`) and supports **Floating Video (Picture-in-Picture)** so the instructor's screen floats above your desktop workspace.

---

## 8. Support Chat, Notifications & Accessibility

- **Support Chat (`ChatWidget`):** Logged-in students can click the floating bottom-right chat button to message instructors/admins in real time. Unread replies trigger a badge on the chat toggle.
- **Notifications (`NotificationDropdown`):** Click the bell icon in the header to view session reminders, grade/completion alerts, chat notifications, and active live classes. Clicking **Mark all / Clear read** manages read items.

---

## 9. Admin & Instructor Control Panel (`/admin`)

Authorized accounts listed in `VITE_ADMIN_EMAILS` access `/admin` via the header. Tabs are organized into three functional groups:

### Group 1: Students & Cohorts
- **Users:** Search registered students by name, email, phone, or company; view profile onboarding status and delete accounts.
- **Classes:** Create and edit multi-student **Cohorts / Batches** (`Power BI` full course or specific module), assign students, mark an entire cohort complete, or bulk-grade all students in a cohort at once.
- **Subscriptions:** View revenue totals, filter enrollments (`All` / `Active` / `Completed`), manually grant subscriptions (**+ Add Subscription**), toggle status, grade individual students (`0–100%` + remarks), or revoke access.

### Group 2: Teaching & Schedule
- **Calendar (Master Schedule):**
  - Click any future date on the calendar or click **+ Schedule Session** to schedule a single session or a **Recurring Series** (`Daily`, `Weekly` with multi-day `Sun–Sat` toggles, `Every 2 Weeks`, or `Monthly` up to `52` occurrences) for an entire **Class** or a **Single Student**.
  - Click any scheduled event to delete that single occurrence or **Delete Entire Series**.
- **Live Classes:** Launch LiveKit classrooms for a **Course/Module**, a **Class Cohort**, or a **1-on-1 Direct User Session**, or click **End All Active Sessions**.

### Group 3: Catalog & Feedback
- **Course Pricing:** Update Power BI full-course and per-module `Video` and `Live` rates in real time in Firestore.
- **Course Reviews:** View all student star ratings and private written feedback comments.
- **Form Submissions:** Read and delete messages submitted through the Contact Us page.

### Temporary Database Reset Tool
- **Temp: Clear All DB** (top-right of Admin Control Panel): Opens a confirmation dialog requiring `DELETE ALL` to wipe all Firestore collections cleanly during testing/staging.
