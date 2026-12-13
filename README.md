# GPREC Smart Attendance Tracker

## Stack and structure
HTML/CSS/JavaScript, Firebase Authentication + Firestore (the backend), Tesseract.js for OCR.
- index.html, style.css: shell and design
- firebase-config.js: your keys. firestore.rules: privacy rules
- store.js: database layer. app.js: screens and rules. ocr.js: timetable grid reader

## Firebase setup
1. console.firebase.google.com > create project > add a Web app.
2. Copy its config into firebase-config.js.
3. Authentication > Sign-in method > enable Email/Password.
4. Firestore Database > create (production mode) > Rules > paste firestore.rules > Publish.
5. Authentication > Settings > Authorized domains > add yourname.github.io.

## Run locally
python -m http.server 8000, then open http://localhost:8000

## GitHub
Add file > Upload files > select all files in this folder > Commit. Settings > Pages serves the site.

## Test checklist
Register two accounts (each sees only its own data); log out and in; upload a timetable; try manual entry;
mark, correct, check calendar and summary. Each student's data is one Firestore document; edit on one device at a time.
