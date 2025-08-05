const https = require('https');
const http = require('http');
const { URL } = require('url');

exports.handler = async (event, context) => {
  console.log('🚀 API Processing Function Called');
  console.log('Method:', event.httpMethod);
  console.log('Headers:', event.headers);
  
  // CORS headers for all responses
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400'
  };

  // Handle preflight OPTIONS request
  if (event.httpMethod === 'OPTIONS') {
    console.log('✅ Handling OPTIONS preflight request');
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ message: 'CORS preflight successful' })
    };
  }

  // Handle GET request for testing
  if (event.httpMethod === 'GET') {
    console.log('✅ Function test endpoint called');
    return {
      statusCode: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ 
        message: 'API Processing Function is working!',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'production'
      })
    };
  }

  // Handle POST requests for API calls
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    console.log('📥 Processing POST request');
    
    // Parse request body
    let requestData;
    try {
      requestData = JSON.parse(event.body || '{}');
      console.log('📋 Request data parsed:', {
        service: requestData.service,
        hasApiKey: !!requestData.apiKey,
        hasData: !!requestData.data
      });
    } catch (parseError) {
      console.error('❌ JSON parse error:', parseError);
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid JSON in request body' })
      };
    }

    const { service, apiKey, data } = requestData;

    // Validate required fields
    if (!service) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Service is required' })
      };
    }

    if (!apiKey) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'API key is required' })
      };
    }

    if (!data) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Data is required' })
      };
    }

    // Configure API endpoints and headers
    let apiUrl, requestHeaders, requestBody;

    switch (service.toLowerCase()) {
      case 'tts':
        console.log('🎵 Processing TTS OpenAI request');
        apiUrl = 'https://api.ttsopenai.com/uapi/v1/text-to-speech';
        requestHeaders = {
          'Content-Type': 'application/json',
          'x-api-key': apiKey.trim()
        };
        requestBody = JSON.stringify({
          text: data.text,
          voice: data.voice || 'PE0214',
          response_format: data.response_format || 'mp3',
          speed: data.speed || 1.0
        });
        break;

      case 'openai':
        console.log('🤖 Processing OpenAI request');
        apiUrl = 'https://api.openai.com/v1/chat/completions';
        requestHeaders = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey.trim()}`
        };
        requestBody = JSON.stringify({
          model: data.model || 'gpt-4',
          messages: data.messages,
          temperature: data.temperature || 0.7,
          max_tokens: data.max_tokens || 2000
        });
        break;

      case 'recraft':
        console.log('🎨 Processing Recraft request');
        apiUrl = 'https://external.api.recraft.ai/v1/images/generations';
        requestHeaders = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey.trim()}`
        };
        requestBody = JSON.stringify({
          prompt: data.prompt,
          style: data.style || 'realistic_image',
          size: data.size || '1024x1024',
          n: data.n || 1
        });
        break;

      default:
        console.error('❌ Unknown service:', service);
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({ error: `Unknown service: ${service}` })
        };
    }

    console.log('📤 Making API call to:', apiUrl);
    console.log('📋 Request headers:', Object.keys(requestHeaders));

    // Make the API call using native Node.js modules
    const apiResponse = await makeHttpRequest(apiUrl, {
      method: 'POST',
      headers: requestHeaders,
      body: requestBody
    });

    console.log('📥 API Response received:', {
      status: apiResponse.statusCode,
      hasBody: !!apiResponse.body
    });

    // Parse response
    let responseData;
    try {
      responseData = JSON.parse(apiResponse.body);
    } catch (parseError) {
      console.error('❌ API response parse error:', parseError);
      responseData = { error: 'Invalid response from API', raw: apiResponse.body };
    }

    // Return successful response
    return {
      statusCode: apiResponse.statusCode,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(responseData)
    };

  } catch (error) {
    console.error('❌ Function error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ 
        error: 'Internal server error',
        message: error.message,
        timestamp: new Date().toISOString()
      })
    };
  }
};

// Helper function to make HTTP requests using native Node.js
function makeHttpRequest(url, options) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const isHttps = urlObj.protocol === 'https:';
    const client = isHttps ? https : http;

    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: {
        'Content-Length': Buffer.byteLength(options.body || ''),
        ...options.headers
      }
    };

    const req = client.request(requestOptions, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: body
        });
      });
    });

    req.on('error', (error) => {
      console.error('HTTP request error:', error);
      reject(error);
    });

    if (options.body) {
      req.write(options.body);
    }
    
    req.end();
  });
}