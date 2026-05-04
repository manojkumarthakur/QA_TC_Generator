# QA AI Assistant 🤖🎫

A powerful, AI-driven QA Assistant that directly integrates with Jira to streamline the software testing and defect creation workflow. With a dynamic UI, the application allows QA Engineers to fetch user stories, generate comprehensive test cases automatically using multiple LLM providers (Local and Cloud), and seamlessly log newly generated defects back into Jira.

## Features

- **Jira Integration**: Fetch existing stories and issues via the Jira REST API (v3). Search for Jira tickets securely using simple text queries.
- **Smart Formatting**: Parses Jira's nested Atlassian Document Format (ADF) out-of-the-box for clean AI context.
- **Multi-Model Support**: Swap effortlessly between multiple top-tier AI providers to generate your test cases and defects:
  - Local Models (via **Ollama**)
  - OpenAI (e.g., GPT-4o)
  - Google Gemini
  - xAI Grok
  - Groq (e.g., Llama 3.3)
- **Generate Test Cases**: With a single click, instantly generate functional, negative, and boundary test cases formatted beautifully as Markdown tables.
- **AI Defect Generation & Creation**: Use AI to quickly generate structured bug reports based on Jira issues, and push the defect directly to your Jira project.
- **Secure Local Storage**: API keys and Jira credentials are persisted securely in your local browser storage.

## Tech Stack

- **Frontend**: React, Vite
- **Backend**: Node.js, Express, native Fetch API

## Prerequisites

Before starting, ensure you have the following installed:
- [Node.js](https://nodejs.org/) (v18+ recommended)
- If you plan to use local models, ensure [Ollama](https://ollama.com/) is installed and running on `localhost:11434`.

## Getting Started

### 1. Setup the Backend
Navigate into the `backend` directory, install dependencies, and start the Express server.
```bash
cd backend
npm install
node server.js
```
The backend will run on `http://localhost:5001`.

### 2. Setup the Frontend
Open a new terminal window, navigate into the `frontend` directory, install dependencies, and start the React app.
```bash
cd frontend
npm install
npm run dev
```
The frontend will be accessible (typically at `http://localhost:5173`).

## Configuration (Settings)
When you launch the app, click the `⚙️` (Settings) icon in the top right to configure:
1. **AI Model Setup**: Select your desired provider and model.
2. **API Keys**: Add the relevant secret API key for cloud models (Ollama requires none).
3. **Jira Integration**:
   - **Domain**: Your Jira instance (e.g., `yourcompany.atlassian.net`)
   - **Email**: Your Atlassian account email
   - **API Token**: [Generate a Jira API Token](https://id.atlassian.com/manage-profile/security/api-tokens)

## Usage
1. **Search or Fetch**: Search for a ticket or manually enter a Jira Ticket ID (e.g., `PROJ-123`).
2. **Review Content**: The UI pulls down the description and Acceptance Criteria for review.
3. **Generate**: Toggle between creating structured Test Cases or drafting a new Bug/Defect.
4. **Push to Jira**: Directly create the defect in your Jira board using the generated outputs!

## License
MIT License
