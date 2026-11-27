# 🚩 FlagPilot: AI DevOps Agent for Flagsmith

**Submission for Toggle Wars: The Flagsmith Experimentation Hackathon**
**Track 02:** AI Agents and Feature Flags

## 🧠 The Problem
Managing feature flags usually requires context-switching: leaving your IDE or chat, logging into a dashboard, finding the right environment, and clicking through menus. While AI can automate this, **giving an AI blind write-access to your production flags is incredibly dangerous.**

## 💡 The Solution: FlagPilot
FlagPilot is an AI DevOps assistant that manages Flagsmith via natural language, built with a strict **Human-in-the-Loop** architecture. 

It can read your project context, propose flag creations, and suggest state toggles (On/Off). However, **it cannot execute anything without human approval.** It intercepts the LLM tool calls and renders a secure UI card, requiring a developer to explicitly click "Approve" before modifying the Flagsmith environment.

## ✨ Features
1. **Context Aware:** Ask the agent "What flags do we have?" and it fetches live data from the Flagsmith Management API.
2. **Draft & Create:** Ask the agent to create a flag. It handles naming conventions (snake_case) and prepares the API payload.
3. **Smart Toggling (v2 Compatible):** Ask the agent to turn a flag on/off. It interacts with Flagsmith's `__future__` API to seamlessly handle v2 feature versioning.
4. **Human-in-the-Loop (HITL):** Every write/mutate operation pauses the AI stream and requires a physical button click to execute.

## 🛠 Tech Stack
- **Frontend/Backend:** Next.js (App Router), React, Tailwind CSS, Lucide Icons
- **AI:** Vercel AI SDK, Custom OpenAI-compatible LLM endpoint
- **Feature Management:** Flagsmith REST API

## 🚀 How to Run Locally

**1. Clone and install**
```bash
git clone https://github.com/YOUR_USERNAME/ToggleWars-FlagPilot.git
cd ToggleWars-FlagPilot
npm install

2. Configure Environment
Create a .env.local file in the root directory and add your keys:
Env

# AI Provider
FREEELLM_API_KEY="your_key"
FREEELLM_BASE_URL="your_endpoint"
FREEELLM_MODEL_NAME="your_model"

# Flagsmith Settings
FLAGSMITH_PROJECT_ID="your_project_id_number"
FLAGSMITH_ENVIRONMENT_ID="your_client_side_env_key"
FLAGSMITH_MASTER_API_KEY="your_master_api_key"

3. Run the development server
Bash

npm run dev

Open http://localhost:3000 in your browser, and start chatting with FlagPilot!