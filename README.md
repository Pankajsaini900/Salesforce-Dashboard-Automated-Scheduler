# Salesforce Dashboard Automated Scheduler & REST Engine

## 🚀 Project Overview
This repository showcases an enterprise-grade automation utility built natively inside Salesforce using a decoupled **Parent-Child Lightning Web Component (LWC)** architecture and an advanced **Asynchronous Apex** framework. The system enables system administrators to dynamically configure, instantiate, modify, and monitor granular dashboard execution frequencies (Hourly, Daily, Weekly, Monthly), completely bypassing standard platform UI refresh limitations via the Salesforce Analytics REST API.

---

## 🛠️ Key Technical & Architectural Implementation

### 1. Decoupled Parent-Child LWC UI Architecture
* **State Mapping & Core Lifecycle:** The parent component (`dashboardScheduler`) orchestrates reactive records retrieval and data table rendering, while isolating modulatory modal mechanics within a specialized child wizard (`dashboardScheduleUI`).
* **Conditional Template Micro-Layouts:** Built advanced template injection switches (`hourlyTemplate`, `dailyTemplate`, `WeeklyTemplate`, `MonthlyTemplate`) to seamlessly transform context input forms (Relative Weeks, Weekday Bitmaps, Specific Dates) depending on selected runtime frequencies.
* **Component Communication Lifecycle:** Leveraged `@api` public entry-points (`openForNewSchedule`, `openForEdit`) to cleanly populate configuration parameters, returning success receipts upstream using unified declarative custom event cascades (`onscheduledsuccess`).

### 2. Full-Scale Client-Side Quartz Cron Generation Engine
* **System Expression Tokenization:** Engineered client-side compiler arrays to serialize intricate inputs into production-ready **Quartz Cron Expressions** (e.g., mapping relative monthly cycles like `0 0 6 ? * SUN#1` or specific variants like `0 0 12 L * ?`).
* **Symmetric Cron Deserialization:** Implemented a matching cron parser in JavaScript to break down system strings into operational states, dynamically re-checking active array UI elements and checkboxes when opening subscriptions in Edit Mode.

### 3. Analytics REST API Callouts via Named Credentials
* **Platform Security Alignment:** Fabricated an asynchronous runtime module (`TestScheduleJobs`) executing native `Database.AllowsCallouts` to push secure programmatic layout instructions to the Salesforce Analytics subsystem (`/analytics/dashboards/{id}`).
* **Secure Token Encapsulation:** Isolated outbound requests from hardcoded instances and active sessions by standardizing transaction pathways through encrypted platform Named Credentials (`callout:SalesforceLocal`).

### 4. Enterprise-Grade Apex Transaction Controllers
* **Defensive Lifecycle Enforcement:** Configured complete validation gates within `TestScheduleJobsController` to cleanly hook into standard scheduling resources (`System.schedule`, `System.abortJob`), preventing overlapping task collisions or duplicated namespaces.
* **Granular UI Spinners:** Threaded custom loading handlers (`isLoading`) through heavy transaction lifecycle routines, providing immediate interface feedback during data upserts.

---

## 🏗️ Technology Stack & Architecture
* **Frontend Layer:** Lightning Web Components (Parent-Child Design Pattern), JavaScript (Reactive UI Lifecycles & Cron Translation Engine), SLDS Responsive Layouts.
* **Asynchronous Backend:** Apex Scheduling Architecture (`Schedulable`), Custom Custom Objects tracking metadata states.
* **API & Integrations:** Salesforce Analytics REST API, Native Named Credentials, JSON Translation Blocks.

---

## 📂 Repository Structure
* `force-app/main/default/lwc/dashboardScheduler/`: Parent layout handling active grid queries, record tables, and delete actions.
* `force-app/main/default/lwc/dashboardScheduleUI/`: Child modal execution panel housing dynamic cron configuration states and UI bindings.
* `force-app/main/default/classes/`:
  * `DashboardController.cls`: UI data stream provider and server-side cron interpretation engine.
  * `TestScheduleJobs.cls`: Schedulable class handling outbound Analytics REST endpoint payloads.
  * `TestScheduleJobsController.cls`: Orchestration controller executing transaction management pipelines for job entries.
