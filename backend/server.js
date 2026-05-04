const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

function adfToText(adf) {
  if (!adf) return '';
  if (typeof adf === 'string') return adf;
  let text = '';
  if (adf.type === 'text') return adf.text || '';
  if (adf.content && Array.isArray(adf.content)) {
    for (const node of adf.content) {
      if (node.type === 'listItem') text += '- ';
      text += adfToText(node);
    }
  }
  if (adf.type === 'paragraph' || adf.type === 'heading') text += '\n\n';
  return text;
}

// A. Fetch Jira Issue
app.get('/api/jira/:ticketId', async (req, res) => {
  try {
    const { ticketId } = req.params;
    const domain = req.headers['x-jira-domain'];
    const email = req.headers['x-jira-email'];
    const token = req.headers['x-jira-token'];

    if (!domain || !email || !token) {
      return res.status(400).json({ error: 'Jira credentials (domain, email, token) are required in headers' });
    }

    // Clean up domain if user entered full URL or .atlassian.net
    let cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0];
    if (!cleanDomain.includes('.atlassian.net')) {
      cleanDomain = `${cleanDomain}.atlassian.net`;
    }

    const auth = Buffer.from(`${email}:${token}`).toString('base64');
    const response = await fetch(`https://${cleanDomain}/rest/api/3/issue/${ticketId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Jira API returned ${response.status}`);
    }

    const data = await response.json();
    
    const summary = data.fields?.summary || '';
    const description = adfToText(data.fields?.description).trim() || 'No description provided.';
    
    let acceptanceCriteria = '';
    for (const key in data.fields) {
      if (key.startsWith('customfield_') && data.fields[key]) {
        let fieldVal = data.fields[key];
        let textVal = '';
        if (typeof fieldVal === 'string') {
          textVal = fieldVal;
        } else if (typeof fieldVal === 'object' && fieldVal.type === 'doc') {
          textVal = adfToText(fieldVal).trim();
        }
        
        if (textVal && textVal.toLowerCase().includes('acceptance')) {
           acceptanceCriteria = textVal;
        }
      }
    }

    const jiraContent = `Title: ${summary}\n\nDescription: ${description}\n\nAcceptance Criteria: ${acceptanceCriteria}`;
    res.json({ title: summary, description, acceptanceCriteria, fullContent: jiraContent });
  } catch (error) {
    console.error('Jira Fetch Error:', error);
    res.status(500).json({ error: 'Failed to fetch Jira ticket' });
  }
});

// B. Generate Test Cases
app.post('/api/generate', async (req, res) => {
  try {
    const { jiraContent, selectedModel, provider, apiKeys, promptType } = req.body;
    
    if (!jiraContent) return res.status(400).json({ error: 'Jira content is required' });

    let finalPrompt = "";
    if (promptType === 'defect') {
      finalPrompt = "Act as QA Engineer. Create a bug report from below issue. Include:\n- Summary\n- Steps\n- Expected Result\n- Actual Result\nKeep it short and structured. Return ONLY a valid JSON object with keys: summary, steps, expectedResult, actualResult.\n\nIssue:\n" + jiraContent;
    } else {
      const systemPrompt = "Act as QA Engineer. Generate test cases from below Jira story. Include functional, negative, and boundary cases. Keep output clear and structured.\n\nPlease format the test cases strictly as a Markdown table with the following columns:\n| Test Case ID | Title | Pre-condition | Test Steps | Test Data | Expected Result | Severity | Type (Positive/Negative/etc.) |\n\n";
      finalPrompt = systemPrompt + jiraContent;
    }

    let replyText = "";

    if (provider === 'openai') {
      if (!apiKeys.openai) throw new Error("OpenAI API key missing");
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKeys.openai}`
        },
        body: JSON.stringify({
          model: selectedModel || 'gpt-3.5-turbo',
          messages: [{ role: 'system', content: "Act as QA Engineer. Keep answer clear and short." }, { role: 'user', content: finalPrompt }]
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      replyText = data.choices[0].message.content;

    } else if (provider === 'gemini') {
      if (!apiKeys.gemini) throw new Error("Gemini API key missing");
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${selectedModel || 'gemini-1.5-flash'}:generateContent?key=${apiKeys.gemini}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: finalPrompt }] }]
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      replyText = data.candidates[0].content.parts[0].text;

    } else if (provider === 'grok') {
      if (!apiKeys.grok) throw new Error("Grok API key missing");
      const response = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKeys.grok}`
        },
        body: JSON.stringify({
          model: selectedModel || 'grok-beta',
          messages: [{ role: 'system', content: "Act as QA Engineer. Keep answer clear and short." }, { role: 'user', content: finalPrompt }]
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      replyText = data.choices[0].message.content;

    } else if (provider === 'groq') {
      if (!apiKeys.groq) throw new Error("Groq API key missing");
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKeys.groq}`
        },
        body: JSON.stringify({
          model: selectedModel || 'llama-3.3-70b-versatile',
          messages: [{ role: 'system', content: "Act as QA Engineer. Keep answer clear and short." }, { role: 'user', content: finalPrompt }]
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      replyText = data.choices[0].message.content;

    } else {
      // Local Ollama
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel || 'phi3',
          prompt: finalPrompt,
          stream: false
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      replyText = data.response;
    }

    res.json({ reply: replyText });
  } catch (error) {
    console.error('Generation Error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate test cases' });
  }
});

// C. Create Jira Defect
app.post('/api/jira/defect', async (req, res) => {
  try {
    const { projectKey, summary, description, steps, expectedResult, actualResult, severity, priority } = req.body;
    const domain = req.headers['x-jira-domain'];
    const email = req.headers['x-jira-email'];
    const token = req.headers['x-jira-token'];

    if (!domain || !email || !token) {
      return res.status(400).json({ error: 'Jira credentials are required' });
    }
    if (!projectKey || !summary) {
      return res.status(400).json({ error: 'Project Key and Summary are required' });
    }

    let cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0];
    if (!cleanDomain.includes('.atlassian.net')) cleanDomain = `${cleanDomain}.atlassian.net`;

    const fullDescription = `${description ? description + '\n\n' : ''}*Steps to Reproduce:*\n${steps || ''}\n\n*Expected Result:*\n${expectedResult || ''}\n\n*Actual Result:*\n${actualResult || ''}\n\n*Severity:*\n${severity || 'Medium'}`;

    const adfDescription = {
      type: "doc",
      version: 1,
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: fullDescription }
          ]
        }
      ]
    };

    const payload = {
      fields: {
        project: { key: projectKey },
        summary: summary,
        description: adfDescription,
        issuetype: { name: "Bug" },
        priority: { name: priority || "Medium" }
      }
    };

    const auth = Buffer.from(`${email}:${token}`).toString('base64');
    const response = await fetch(`https://${cleanDomain}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.errorMessages?.[0] || 'Failed to create defect in Jira');

    res.json({ key: data.key, message: 'Defect created successfully' });
  } catch (error) {
    console.error('Defect Creation Error:', error);
    res.status(500).json({ error: error.message || 'Failed to create defect' });
  }
});

// D. Search Jira Tickets
app.post('/api/jira/search', async (req, res) => {
  try {
    const { searchText, projectKey } = req.body;
    const domain = req.headers['x-jira-domain'];
    const email = req.headers['x-jira-email'];
    const token = req.headers['x-jira-token'];

    if (!domain || !email || !token) {
      return res.status(400).json({ error: 'Jira credentials are required' });
    }
    if (!searchText) {
      return res.status(400).json({ error: 'Search text is required' });
    }

    let cleanDomain = domain.replace(/^https?:\/\//, '').split('/')[0];
    if (!cleanDomain.includes('.atlassian.net')) cleanDomain = `${cleanDomain}.atlassian.net`;

    let jql = `text ~ "${searchText.replace(/"/g, '\\"')}"`;
    if (projectKey) {
       jql += ` AND project = "${projectKey}"`;
    }
    jql += ` ORDER BY updated DESC`;

    const payload = {
      jql,
      maxResults: 10,
      fields: ["summary", "status", "issuetype"]
    };

    const auth = Buffer.from(`${email}:${token}`).toString('base64');
    const response = await fetch(`https://${cleanDomain}/rest/api/3/search`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.errorMessages?.[0] || 'Failed to search Jira tickets');

    const issues = (data.issues || []).map(issue => ({
      key: issue.key,
      summary: issue.fields?.summary || 'No Summary',
      type: issue.fields?.issuetype?.name || 'Unknown',
      status: issue.fields?.status?.name || 'Unknown'
    }));

    res.json({ issues });
  } catch (error) {
    console.error('Jira Search Error:', error);
    res.status(500).json({ error: error.message || 'Failed to search tickets' });
  }
});

// For models dropdown
app.get('/api/models', async (req, res) => {
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    const data = await response.json();
    res.json(data.models || []);
  } catch (error) {
    res.json([]);
  }
});

app.listen(5001, () => console.log('Backend running on http://localhost:5001'));
