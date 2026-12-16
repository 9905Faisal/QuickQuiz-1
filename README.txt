QUICKQUIZ — VERCEL CONTAINER DEPLOYMENT
======================================

WHAT THIS PACKAGE DOES
----------------------
Vercel builds Dockerfile.vercel, compiles web_server.cpp into a C++ HTTP server,
and starts it automatically as a Vercel Container Function. The same C++
process serves the HTML/CSS/JavaScript website and its /api/* endpoints.
There are no .bat files and no local server startup step for visitors.

DEPLOY
------
1. Extract this ZIP.
2. Create a GitHub repository.
3. Upload the CONTENTS of this folder to the ROOT of the repository
   (Dockerfile.vercel, vercel.json, web_server.cpp, main.cpp, public/, data/).
   Do not upload an extra enclosing folder layer.
4. In Vercel, choose Add New -> Project and import that GitHub repository.
5. Leave the project root at the repository root. The container preset is
   specified in vercel.json; Dockerfile.vercel takes precedence over framework
   auto-detection.
6. Deploy and open the Vercel HTTPS URL.
7. Test: https://YOUR-PROJECT.vercel.app/api/health
   Expected JSON: {"ok":true,"server":"QuickQuiz C++"}

IMPORTANT DATA LIMITATION
-------------------------
Teacher and general-quiz questions use the same C++ `/api/questions` endpoint
and are stored as JSON in `DATA_DIR/questions.json`. For local use, the default
`DATA_DIR` is the project's `data/` folder. Set `DATA_DIR` to a persistent,
writable folder to keep questions across server restarts. Existing
`questions.db` data is imported into the JSON file the first time the server
starts after this update.

Vercel's configured `DATA_DIR` is `/tmp/quickquiz-data`. That directory is
temporary: question files can disappear when a container restarts, and separate
container instances do not share files. The server logs a warning when it uses
`/tmp`. Local JSON storage is not permanent production storage on Vercel. To
guarantee production persistence without an external database, the hosting
platform must provide a persistent volume mounted as `DATA_DIR`; if it does not,
the platform needs some other durable storage. Exam rooms and submissions are
also kept in process memory and are not shared across restarts or instances.

No API key or external service is used by local question storage. The teacher
panel, General Quiz, and student exam flow all read questions from the same
backend JSON file via `/api/questions`.

PROJECT FILES
-------------
web_server.cpp       C++ HTTP server and quiz/exam API
main.cpp             Original standalone console program, retained as requested
Dockerfile.vercel    Builds and starts the website's C++ HTTP server
vercel.json          Selects Vercel's Container runtime
public/              Website HTML, CSS and JavaScript
data/               Starter questions and local questions.json storage

DEMO TEACHER PASSWORD
---------------------
1234. Change this and implement proper authentication before public use.

The C++ server is compiled by Dockerfile.vercel. A live Vercel deployment has
not been performed; Vercel storage behavior should be checked against the
project's current hosting plan and configuration.
