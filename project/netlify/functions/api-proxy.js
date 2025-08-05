exports.handler = async (event, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers };
  }

  try {
    const { service, apiKey, data } = JSON.parse(event.body);
    
    let url = '';
    let requestHeaders = { 'Content-Type': 'application/json' };
    
    if (service === 'tts') {
      url = 'https://api.ttsopenai.com/uapi/v1/text-to-speech';
      requestHeaders['x-api-key'] = apiKey;
    } else if (service === 'openai') {
      url = 'https://api.openai.com/v1/chat/completions';
      requestHeaders['Authorization'] = `Bearer ${apiKey}`;
    } else if (service === 'recraft') {
      url = 'https://external.api.recraft.ai/v1';
      requestHeaders['Authorization'] = `Bearer ${apiKey}`;
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(data)
    });
    
    const result = await response.json();
    
    return {
      statusCode: response.status,
      headers,
      body: JSON.stringify(result)
    };
    
  } catch (error) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message })
    };
  }
};