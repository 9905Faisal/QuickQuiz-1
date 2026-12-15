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
This package is deployable as a Vercel HTTP container, but the current app stores
exam rooms and submissions in process memory. Questions are written under
/tmp/quickquiz-data, which is temporary. Vercel container functions can scale to
multiple instances and scale down when idle. Therefore, rooms and saved questions
are NOT reliably shared or persistent across restarts/instances. Before using
QuickQuiz for real classes with multiple students, the app needs a shared database
and the C++ code must read/write room, question, and submission data there.

PROJECT FILES
-------------
web_server.cpp       C++ HTTP server and quiz/exam API
main.cpp             Original standalone console program, retained as requested
Dockerfile.vercel    Builds and starts the website's C++ HTTP server
vercel.json          Selects Vercel's Container runtime
public/              Website HTML, CSS and JavaScript
data/               Starter question data (runtime data is temporary on Vercel)

DEMO TEACHER PASSWORD
---------------------
1234. Change this and implement proper authentication before public use.

This package was prepared and the C++ server was compiled/tested locally in the
available Linux environment. A live Vercel deployment has not been performed.
