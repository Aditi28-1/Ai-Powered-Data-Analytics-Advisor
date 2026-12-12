# AI-Powered Data Analytics Advisor

Upload a dataset and get an automatic data profile, plus recommendations on which machine learning algorithms and analytical techniques suit it.

## Features
- CSV and Excel upload
- Automatic detection of column types, missing values, duplicates and outliers
- Gemini-generated analytical objectives, target and input variables
- Ranked algorithm recommendations with justification
- Business applications, expected outcomes and limitations
- Google Sign-In using Firebase Authentication
- Downloadable report

The app recommends algorithms; it does not train or run them.

## Tech Stack
React, Node.js, Gemini API, Firebase Authentication, PapaParse, SheetJS

## How It Works
1. The dataset is profiled in code.
2. The server sends the profile and a few masked sample rows to Gemini.
3. Gemini returns structured recommendations, which are shown in the UI.

## Run Locally
```bash
npm install
# add GEMINI_API_KEY to .env.local
npm run dev
```

## Live Demo
[Add your published app link]

## Author
Sachin — [github.com/SachinNegi18](https://github.com/SachinNegi18)
