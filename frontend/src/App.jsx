import React, { useState, useEffect } from 'react';

function App() {
  const [ticketId, setTicketId] = useState('');
  const [jiraContent, setJiraContent] = useState('');
  const [testCases, setTestCases] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const [activeTab, setActiveTab] = useState('testCases');
  const [defectSuccess, setDefectSuccess] = useState('');
  const [defect, setDefect] = useState({
    summary: '',
    description: '',
    steps: '',
    expectedResult: '',
    actualResult: '',
    severity: 'Medium',
    priority: 'Medium'
  });

  // Settings State
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('qaSettings');
    return saved ? JSON.parse(saved) : {
      provider: 'ollama',
      model: 'phi3',
      openaiKey: '',
      geminiKey: '',
      grokKey: '',
      groqKey: '',
      jiraDomain: '',
      jiraEmail: '',
      jiraToken: ''
    };
  });

  const [localModels, setLocalModels] = useState([]);

  useEffect(() => {
    localStorage.setItem('qaSettings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    const fetchLocalModels = async () => {
      try {
        const response = await fetch('http://localhost:5001/api/models');
        const data = await response.json();
        setLocalModels(data);
      } catch (err) {
        console.error('Failed to fetch local models');
      }
    };
    fetchLocalModels();
  }, []);

  const updateSetting = (key, value) => setSettings(prev => ({ ...prev, [key]: value }));

  const searchTickets = async () => {
    if (!searchText) return;
    setIsSearching(true);
    setError('');
    setSearchResults([]);
    
    try {
      const response = await fetch('http://localhost:5001/api/jira/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jira-domain': settings.jiraDomain,
          'x-jira-email': settings.jiraEmail,
          'x-jira-token': settings.jiraToken
        },
        body: JSON.stringify({ searchText })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Search failed');
      
      setSearchResults(data.issues);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSearching(false);
    }
  };

  const fetchJiraTicket = async () => {
    if (!ticketId) {
      setError('Please enter a Jira Ticket ID');
      return;
    }
    if (!settings.jiraDomain || !settings.jiraEmail || !settings.jiraToken) {
      setError('Please configure Jira credentials in settings');
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`http://localhost:5001/api/jira/${ticketId}`, {
        headers: {
          'x-jira-domain': settings.jiraDomain,
          'x-jira-email': settings.jiraEmail,
          'x-jira-token': settings.jiraToken
        }
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to fetch Jira ticket');
      
      setJiraContent(data.fullContent);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const generateTestCases = async () => {
    if (!jiraContent) {
      setError('Please fetch a Jira ticket or enter content first');
      return;
    }

    setIsLoading(true);
    setError('');
    setTestCases('');

    try {
      const response = await fetch('http://localhost:5001/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jiraContent,
          provider: settings.provider,
          selectedModel: settings.model,
          apiKeys: {
            openai: settings.openaiKey,
            gemini: settings.geminiKey,
            grok: settings.grokKey,
            groq: settings.groqKey
          }
        })
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Generation failed');
      
      setTestCases(data.reply);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDefectChange = (field, value) => {
    setDefect(prev => ({ ...prev, [field]: value }));
  };

  const generateDefect = async () => {
    if (!jiraContent) {
      setError('Please fetch a Jira ticket or enter content first');
      return;
    }

    setIsLoading(true);
    setError('');
    setDefectSuccess('');

    try {
      const response = await fetch('http://localhost:5001/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jiraContent,
          provider: settings.provider,
          selectedModel: settings.model,
          promptType: 'defect',
          apiKeys: {
            openai: settings.openaiKey,
            gemini: settings.geminiKey,
            grok: settings.grokKey,
            groq: settings.groqKey
          }
        })
      });
      
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Defect generation failed');
      
      let parsedResult;
      try {
        const match = data.reply.match(/```json\n([\s\S]*?)\n```/) || data.reply.match(/```([\s\S]*?)```/);
        const jsonStr = match ? match[1] : data.reply;
        parsedResult = JSON.parse(jsonStr.trim());
      } catch (e) {
        console.error("Parse Error:", e, "Raw output:", data.reply);
        throw new Error("Failed to parse AI output. AI must return valid JSON.");
      }

      setDefect(prev => ({
        ...prev,
        summary: parsedResult.summary || '',
        description: parsedResult.description || '',
        steps: parsedResult.steps || '',
        expectedResult: parsedResult.expectedResult || '',
        actualResult: parsedResult.actualResult || ''
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const createDefect = async () => {
    if (!ticketId) {
      setError('Please enter a Jira Ticket ID to determine the Project Key');
      return;
    }
    if (!defect.summary) {
      setError('Defect Summary is required');
      return;
    }
    
    const projectKey = ticketId.split('-')[0];
    
    setIsLoading(true);
    setError('');
    setDefectSuccess('');

    try {
      const response = await fetch('http://localhost:5001/api/jira/defect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-jira-domain': settings.jiraDomain,
          'x-jira-email': settings.jiraEmail,
          'x-jira-token': settings.jiraToken
        },
        body: JSON.stringify({
          projectKey,
          ...defect
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to create defect');
      
      setDefectSuccess(`Defect created successfully: ${data.key}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };



  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', padding: '20px', boxSizing: 'border-box', fontFamily: 'sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0 }}>QA AI Assistant</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '14px', color: '#666', background: '#f1f1f1', padding: '5px 10px', borderRadius: '15px' }}>
            {settings.provider.toUpperCase()} ({settings.model})
          </span>
          <button onClick={() => setShowSettings(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '24px' }}>
            ⚙️
          </button>
        </div>
      </div>

      {error && <div style={{ background: '#ffebee', color: '#c62828', padding: '10px', borderRadius: '4px', marginBottom: '20px' }}>{error}</div>}

      <div style={{ display: 'flex', gap: '20px', flex: 1, overflow: 'hidden' }}>
        
        {/* Left Column - Input */}
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          <div style={{ display: 'flex', gap: '10px' }}>
            <input 
              value={ticketId} 
              onChange={(e) => setTicketId(e.target.value)} 
              placeholder="Enter Jira Ticket ID (e.g. PROJ-123)" 
              style={{ flex: 1, padding: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
            />
            <button onClick={fetchJiraTicket} disabled={isLoading} style={{ padding: '10px 20px', background: '#28a745', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              {isLoading ? '...' : 'Fetch Ticket'}
            </button>
          </div>

          <div style={{ background: '#f4f5f7', padding: '10px', borderRadius: '4px', border: '1px solid #e0e0e0' }}>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px', fontSize: '13px', color: '#333' }}>🔍 Search Tickets by Text</label>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input 
                value={searchText} 
                onChange={(e) => setSearchText(e.target.value)} 
                placeholder="e.g. login error" 
                style={{ flex: 1, padding: '8px', border: '1px solid #ccc', borderRadius: '4px' }}
              />
              <button onClick={searchTickets} disabled={isSearching} style={{ padding: '8px 15px', background: '#0052cc', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                {isSearching ? '...' : 'Search'}
              </button>
            </div>
            
            {searchResults.length > 0 && (
              <div style={{ marginTop: '10px', maxHeight: '120px', overflowY: 'auto', background: '#fff', border: '1px solid #ddd', borderRadius: '4px' }}>
                {searchResults.map(issue => (
                  <div key={issue.key} onClick={() => { setTicketId(issue.key); setSearchResults([]); setSearchText(''); }} style={{ padding: '8px', borderBottom: '1px solid #eee', cursor: 'pointer', fontSize: '13px' }} title="Click to set ID">
                    <strong style={{ color: '#0052cc' }}>{issue.key}</strong>: {issue.summary}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Jira Content</label>
            <textarea 
              value={jiraContent} 
              onChange={(e) => setJiraContent(e.target.value)} 
              placeholder="Jira description and criteria will appear here... you can also type manually."
              style={{ width: '100%', flex: 1, padding: '10px', border: '1px solid #ccc', borderRadius: '4px', boxSizing: 'border-box', resize: 'none' }}
            />
          </div>

          <button onClick={generateTestCases} disabled={isLoading} style={{ width: '100%', padding: '12px', background: '#007bff', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' }}>
            {isLoading ? 'Generating...' : 'Generate Test Cases'}
          </button>
        </div>

        {/* Right Column - Output */}
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column' }}>
          
          <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
            <button onClick={() => setActiveTab('testCases')} style={{ padding: '8px 15px', background: activeTab === 'testCases' ? '#0052cc' : '#f4f5f7', color: activeTab === 'testCases' ? 'white' : '#333', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Test Cases</button>
            <button onClick={() => setActiveTab('defect')} style={{ padding: '8px 15px', background: activeTab === 'defect' ? '#0052cc' : '#f4f5f7', color: activeTab === 'defect' ? 'white' : '#333', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Create Defect</button>
          </div>

          {activeTab === 'testCases' && (
            <div style={{ background: '#f8f9fa', padding: '20px', border: '1px solid #ddd', borderRadius: '4px', whiteSpace: 'pre-wrap', flex: 1, overflowY: 'auto', boxSizing: 'border-box' }}>
              {testCases || <span style={{ color: '#aaa' }}>Test cases will appear here...</span>}
            </div>
          )}

          {activeTab === 'defect' && (
            <div style={{ background: '#f8f9fa', padding: '20px', border: '1px solid #ddd', borderRadius: '4px', flex: 1, overflowY: 'auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {defectSuccess && <div style={{ background: '#d4edda', color: '#155724', padding: '10px', borderRadius: '4px' }}>{defectSuccess}</div>}
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                 <h4 style={{ margin: 0, color: '#333' }}>Defect Details</h4>
                 <button onClick={generateDefect} disabled={isLoading} style={{ padding: '6px 12px', background: '#6554c0', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>✨ Generate with AI</button>
              </div>

              <input placeholder="Summary" value={defect.summary} onChange={e => handleDefectChange('summary', e.target.value)} style={{ padding: '8px', border: '1px solid #ccc', borderRadius: '4px', fontFamily: 'inherit' }} />
              <textarea placeholder="Description" value={defect.description} onChange={e => handleDefectChange('description', e.target.value)} style={{ padding: '8px', border: '1px solid #ccc', borderRadius: '4px', minHeight: '60px', fontFamily: 'inherit' }} />
              <textarea placeholder="Steps to Reproduce" value={defect.steps} onChange={e => handleDefectChange('steps', e.target.value)} style={{ padding: '8px', border: '1px solid #ccc', borderRadius: '4px', minHeight: '60px', fontFamily: 'inherit' }} />
              <textarea placeholder="Expected Result" value={defect.expectedResult} onChange={e => handleDefectChange('expectedResult', e.target.value)} style={{ padding: '8px', border: '1px solid #ccc', borderRadius: '4px', minHeight: '60px', fontFamily: 'inherit' }} />
              <textarea placeholder="Actual Result" value={defect.actualResult} onChange={e => handleDefectChange('actualResult', e.target.value)} style={{ padding: '8px', border: '1px solid #ccc', borderRadius: '4px', minHeight: '60px', fontFamily: 'inherit' }} />
              
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px', color: '#555' }}>Severity</label>
                  <select value={defect.severity} onChange={e => handleDefectChange('severity', e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #ccc', borderRadius: '4px' }}>
                    <option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option>
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '12px', marginBottom: '4px', color: '#555' }}>Priority</label>
                  <select value={defect.priority} onChange={e => handleDefectChange('priority', e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #ccc', borderRadius: '4px' }}>
                    <option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option>
                  </select>
                </div>
              </div>

              <button onClick={createDefect} disabled={isLoading} style={{ marginTop: '10px', padding: '10px', background: '#ff5630', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>Create Defect in Jira</button>
            </div>
          )}
        </div>

      </div>

      {showSettings && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div style={{ background: '#f4f6f8', padding: '0', borderRadius: '12px', width: '500px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            
            <div style={{ padding: '20px 25px', background: '#fff', borderBottom: '1px solid #eaeaea', borderTopLeftRadius: '12px', borderTopRightRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, color: '#333' }}>⚙️ Configuration</h3>
              <button onClick={() => setShowSettings(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#888' }}>&times;</button>
            </div>
            
            <div style={{ padding: '25px' }}>
              
              <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', marginBottom: '20px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                <h4 style={{ margin: '0 0 15px 0', color: '#0052cc', display: 'flex', alignItems: 'center', gap: '8px' }}>🤖 AI Model Setup</h4>
                
                <div style={{ marginBottom: '15px' }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Provider</label>
                  <select value={settings.provider} onChange={(e) => {
                    const val = e.target.value;
                    updateSetting('provider', val);
                    if (val === 'openai') updateSetting('model', 'gpt-4o');
                    else if (val === 'gemini') updateSetting('model', 'gemini-1.5-flash');
                    else if (val === 'grok') updateSetting('model', 'grok-beta');
                    else if (val === 'groq') updateSetting('model', 'llama-3.3-70b-versatile');
                    else if (localModels.length > 0) updateSetting('model', localModels[0].name);
                  }} style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none' }}>
                    <option value="ollama">Ollama (Local)</option>
                    <option value="openai">OpenAI (ChatGPT)</option>
                    <option value="gemini">Google (Gemini)</option>
                    <option value="grok">xAI (Grok)</option>
                    <option value="groq">Groq</option>
                  </select>
                </div>

                <div style={{ marginBottom: '5px' }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Model</label>
                  <select value={settings.model} onChange={(e) => updateSetting('model', e.target.value)} style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none' }}>
                    {settings.provider === 'openai' && <><option value="gpt-4o">gpt-4o</option><option value="gpt-3.5-turbo">gpt-3.5-turbo</option></>}
                    {settings.provider === 'gemini' && <><option value="gemini-1.5-flash">gemini-1.5-flash</option><option value="gemini-1.5-pro">gemini-1.5-pro</option></>}
                    {settings.provider === 'grok' && <><option value="grok-beta">grok-beta</option></>}
                    {settings.provider === 'groq' && <><option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option><option value="llama-3.1-8b-instant">llama-3.1-8b-instant</option><option value="gemma2-9b-it">gemma2-9b-it</option></>}
                    {settings.provider === 'ollama' && (localModels.length > 0 ? localModels.map(m => <option key={m.name} value={m.name}>{m.name}</option>) : <option value="phi3">phi3</option>)}
                  </select>
                </div>
              </div>

              <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', marginBottom: '20px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                <h4 style={{ margin: '0 0 15px 0', color: '#00875a', display: 'flex', alignItems: 'center', gap: '8px' }}>🔑 API Keys</h4>
                {settings.provider === 'openai' && (
                  <div><label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>OpenAI API Key</label><input type="password" value={settings.openaiKey || ''} onChange={e => updateSetting('openaiKey', e.target.value)} placeholder="sk-..." style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} /></div>
                )}
                {settings.provider === 'gemini' && (
                  <div><label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Gemini API Key</label><input type="password" value={settings.geminiKey || ''} onChange={e => updateSetting('geminiKey', e.target.value)} placeholder="AIza..." style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} /></div>
                )}
                {settings.provider === 'grok' && (
                  <div><label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Grok API Key</label><input type="password" value={settings.grokKey || ''} onChange={e => updateSetting('grokKey', e.target.value)} placeholder="xoxb-..." style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} /></div>
                )}
                {settings.provider === 'groq' && (
                  <div><label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Groq API Key</label><input type="password" value={settings.groqKey || ''} onChange={e => updateSetting('groqKey', e.target.value)} placeholder="gsk_..." style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} /></div>
                )}
                {settings.provider === 'ollama' && <div style={{ fontSize: '13px', color: '#666' }}>Local Ollama doesn't require an API key. It runs completely locally on your machine!</div>}
              </div>

              <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                <h4 style={{ margin: '0 0 15px 0', color: '#ff5630', display: 'flex', alignItems: 'center', gap: '8px' }}>🎫 Jira Integration</h4>
                
                <div style={{ marginBottom: '15px' }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Jira Domain <span style={{fontWeight: 'normal', color: '#888'}}>(e.g. yourcompany.atlassian.net)</span></label>
                  <input value={settings.jiraDomain || ''} onChange={e => updateSetting('jiraDomain', e.target.value)} placeholder="company.atlassian.net" style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <div style={{ marginBottom: '15px' }}>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Jira Email</label>
                  <input value={settings.jiraEmail || ''} onChange={e => updateSetting('jiraEmail', e.target.value)} placeholder="you@company.com" style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: 'bold', color: '#555' }}>Jira API Token</label>
                  <input type="password" value={settings.jiraToken || ''} onChange={e => updateSetting('jiraToken', e.target.value)} placeholder="Your Atlassian API Token" style={{ width: '100%', padding: '10px', border: '1px solid #ccc', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' }} />
                </div>
              </div>

            </div>

            <div style={{ padding: '15px 25px', background: '#fff', borderTop: '1px solid #eaeaea', borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button onClick={() => setShowSettings(false)} style={{ padding: '10px 20px', border: '1px solid #ccc', background: '#fff', cursor: 'pointer', borderRadius: '6px', fontWeight: 'bold', color: '#555' }}>Cancel</button>
              <button onClick={() => setShowSettings(false)} style={{ padding: '10px 20px', border: 'none', background: '#0052cc', color: 'white', cursor: 'pointer', borderRadius: '6px', fontWeight: 'bold' }}>Save Changes</button>
            </div>
            
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
