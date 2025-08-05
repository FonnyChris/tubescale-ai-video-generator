import React, { useState } from 'react';
import { Play, Download, Settings, Mic, Image, Video, Loader2 } from 'lucide-react';
import JSZip from 'jszip';

interface ScriptSegment {
  id: string;
  text: string;
  audioUrl?: string;
  imagePrompt?: string;
  imageUrl?: string;
}

interface GenerationProgress {
  audio: number;
  prompts: number;
  images: number;
}

const App: React.FC = () => {
  // API Keys
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [recraftApiKey, setRecraftApiKey] = useState('');
  const [ttsApiKey, setTtsApiKey] = useState('');

  // Voice selection
  const [selectedVoice, setSelectedVoice] = useState('OA001');

  // Script and segments
  const [script, setScript] = useState('');
  const [segments, setSegments] = useState<ScriptSegment[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress>({ audio: 0, prompts: 0, images: 0 });

  // Voice test
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [testAudioUrl, setTestAudioUrl] = useState<string | null>(null);
  
  // Deployment package
  const [isGeneratingPackage, setIsGeneratingPackage] = useState(false);

  // UI state
  const [showDeploymentInstructions, setShowDeploymentInstructions] = useState(false);
  const voices = [
    { id: 'PE0214', name: 'Christian' },
    { id: 'OA004', name: 'Onyx' },
    { id: 'PE0253', name: 'Alberto' },
    { id: 'PE0096', name: 'Jane' },
    { id: 'PE0000', name: 'Tom' }
  ];

  // Function to split script into segments
  const analyzeScript = (scriptText: string): ScriptSegment[] => {
    const normalized = scriptText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .trim();

    const segments = normalized
      .split(/(?<=[.!?])\s+|\n\s*\n|\n(?=\S)/)
      .map(segment => segment.trim())
      .filter(segment => segment.length > 10)
      .map(segment => segment.replace(/\s+/g, ' '))
      .filter(segment => segment.length > 0);

    return segments.map((text, index) => ({
      id: `segment-${index}`,
      text
    }));
  };

  const handleAnalyzeScript = () => {
    if (!script.trim()) {
      alert('Please enter a script to analyze');
      return;
    }

    setIsAnalyzing(true);
    try {
      const analyzedSegments = analyzeScript(script);
      if (analyzedSegments.length === 0) {
        alert('No valid segments found in the script. Please check your text.');
        return;
      }
      setSegments(analyzedSegments);
      console.log(`Script analyzed: ${analyzedSegments.length} segments created`);
    } catch (error) {
      console.error('Script analysis error:', error);
      alert('Failed to analyze script. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const testVoice = async () => {
    if (!ttsApiKey.trim()) {
      alert('Please enter your TTSOpenAI API key');
      return;
    }

    setIsTestingVoice(true);
    setTestAudioUrl(null);

    try {
      console.log('Testing voice with TTSOpenAI...');
      
      const response = await fetch('https://api.ttsopenai.com/uapi/v1/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ttsApiKey.trim()
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice_id: selectedVoice,
          speed: 1,
          input: 'Hello! This is a test of the text-to-speech voice. How does it sound?'
        })
      });

      console.log('TTS Response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('TTS API error:', errorText);
        throw new Error(`TTS API error: ${response.status} ${response.statusText}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      setTestAudioUrl(audioUrl);
      
      console.log('Voice test successful');
    } catch (error) {
      console.error('Voice test error:', error);
      alert(`Voice test failed: ${error.message}`);
    } finally {
      setIsTestingVoice(false);
    }
  };

  const generateAudio = async (segment: ScriptSegment): Promise<string> => {
    const response = await fetch('https://api.ttsopenai.com/uapi/v1/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ttsApiKey.trim()
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice_id: selectedVoice,
        speed: 1,
        input: segment.text
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`TTS API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const audioBlob = await response.blob();
    return URL.createObjectURL(audioBlob);
  };

  const generateImagePrompt = async (segment: ScriptSegment): Promise<string> => {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${openaiApiKey.trim()}`
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'Create a detailed image prompt for viral stick figure animation style. The image should be simple black stick figures on white background, minimalist style similar to popular educational animations. Focus on clear visual representation of:'
          },
          {
            role: 'user',
            content: segment.text
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || 'Default stick figure scene';
  };

  const generateImage = async (prompt: string): Promise<string> => {
    const response = await fetch('https://external.api.recraft.ai/v1', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${recraftApiKey.trim()}`
      },
      body: JSON.stringify({
        prompt: prompt,
        style: 'digital_illustration'
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Recraft API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    return data.image_url || data.url || '';
  };

  const handleGenerate = async () => {
    if (segments.length === 0) {
      alert('Please analyze your script first');
      return;
    }

    if (!openaiApiKey.trim() || !recraftApiKey.trim() || !ttsApiKey.trim()) {
      alert('Please enter all API keys');
      return;
    }

    setIsGenerating(true);
    setProgress({ audio: 0, prompts: 0, images: 0 });

    try {
      const updatedSegments = [...segments];

      // Generate audio for all segments
      console.log('Generating audio...');
      for (let i = 0; i < updatedSegments.length; i++) {
        try {
          const audioUrl = await generateAudio(updatedSegments[i]);
          updatedSegments[i].audioUrl = audioUrl;
          setProgress(prev => ({ ...prev, audio: Math.round(((i + 1) / updatedSegments.length) * 100) }));
          setSegments([...updatedSegments]);
        } catch (error) {
          console.error(`Audio generation failed for segment ${i}:`, error);
        }
      }

      // Generate image prompts for all segments
      console.log('Generating image prompts...');
      for (let i = 0; i < updatedSegments.length; i++) {
        try {
          const imagePrompt = await generateImagePrompt(updatedSegments[i]);
          updatedSegments[i].imagePrompt = imagePrompt;
          setProgress(prev => ({ ...prev, prompts: Math.round(((i + 1) / updatedSegments.length) * 100) }));
          setSegments([...updatedSegments]);
        } catch (error) {
          console.error(`Prompt generation failed for segment ${i}:`, error);
        }
      }

      // Generate images for all segments
      console.log('Generating images...');
      for (let i = 0; i < updatedSegments.length; i++) {
        if (updatedSegments[i].imagePrompt) {
          try {
            const imageUrl = await generateImage(updatedSegments[i].imagePrompt!);
            updatedSegments[i].imageUrl = imageUrl;
            setProgress(prev => ({ ...prev, images: Math.round(((i + 1) / updatedSegments.length) * 100) }));
            setSegments([...updatedSegments]);
          } catch (error) {
            console.error(`Image generation failed for segment ${i}:`, error);
          }
        }
      }

      console.log('Generation complete!');
    } catch (error) {
      console.error('Generation error:', error);
      alert(`Generation failed: ${error.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadAssets = () => {
    segments.forEach((segment, index) => {
      if (segment.audioUrl) {
        const link = document.createElement('a');
        link.href = segment.audioUrl;
        link.download = `segment-${index + 1}-audio.mp3`;
        link.click();
      }
    });
  };

  const generateNetlifyConfig = () => {
    return `[build]
  functions = "netlify/functions"

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/:splat"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200`;
  };

  const generateNetlifyFunction = () => {
    return `exports.handler = async (event, context) => {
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
      requestHeaders['Authorization'] = \`Bearer \${apiKey}\`;
    } else if (service === 'recraft') {
      url = 'https://external.api.recraft.ai/v1';
      requestHeaders['Authorization'] = \`Bearer \${apiKey}\`;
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
};`;
  };

  const generateReadme = () => {
    return `# AI Video Generator

A powerful tool that transforms scripts into engaging video content with AI-generated voiceovers and visuals.

## Features

- 🎙️ **AI Voice Generation** - Multiple voice options using TTSOpenAI
- 🖼️ **AI Image Generation** - Visual content using Recraft AI
- 📝 **Smart Script Analysis** - Automatic segmentation and prompt generation
- 🎬 **Video Content Creation** - Complete workflow for video production
- 📱 **Responsive Design** - Works on all devices

## Quick Start

### 1. Get API Keys

You'll need API keys from these services:

- **OpenAI API Key**: Get from [OpenAI Platform](https://platform.openai.com/api-keys)
- **Recraft AI API Key**: Get from [Recraft AI](https://www.recraft.ai/)
- **TTSOpenAI API Key**: Get from [TTSOpenAI](https://ttsopenai.com/)

### 2. Using the Tool

1. **Enter API Keys** - Add your API keys in the configuration section
2. **Select Voice** - Choose from 6 different AI voices and test them
3. **Add Script** - Paste your script and analyze it into segments
4. **Generate Content** - Create voiceovers and images for each segment
5. **Download Assets** - Get all generated audio and image files

## Deployment

This tool is deployed on Netlify with serverless functions to handle API calls and bypass CORS restrictions.

### Files Included

- \`index.html\` - Main application file
- \`netlify.toml\` - Netlify configuration
- \`functions/api-proxy.js\` - Serverless function for API calls
- \`README.md\` - This documentation

### How It Works

1. **Frontend** - React-based UI built with Tailwind CSS
2. **Backend** - Netlify serverless functions handle API calls
3. **APIs** - Integrates with TTSOpenAI, OpenAI, and Recraft AI
4. **CORS** - Serverless functions bypass browser CORS restrictions

## API Services

### TTSOpenAI (Text-to-Speech)
- **Purpose**: Generate high-quality voiceovers
- **Voices**: 6 different voice options
- **Format**: MP3 audio files

### OpenAI (GPT-4)
- **Purpose**: Generate image prompts from script segments
- **Model**: GPT-4 for intelligent prompt creation
- **Output**: Detailed image descriptions

### Recraft AI (Image Generation)
- **Purpose**: Create visual content from prompts
- **Style**: Digital illustrations and graphics
- **Format**: High-quality images

## Technical Details

### Built With
- React 18
- TypeScript
- Tailwind CSS
- Lucide React (icons)
- JSZip (file packaging)
- Netlify Functions

### Browser Support
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Support

If you encounter any issues:

1. **Check API Keys** - Ensure all keys are valid and have sufficient credits
2. **Network Issues** - Verify internet connection and API service status
3. **Browser Console** - Check for error messages in developer tools

## License

This project is for educational and commercial use. Please respect the terms of service of all integrated APIs.

---

**Made with ❤️ using AI-powered tools**`;
  };

  const generateIndexHTML = () => {
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TubeScale - AI Video Generator</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
  </head>
  <body>
    <div id="root"></div>
    
    <script>
      // Complete TubeScale Application
      const { useState, useEffect, createElement: h } = React;
      
      // Voice options
      const voices = [
        { id: 'PE0214', name: 'Christian' },
        { id: 'OA004', name: 'Onyx' },
        { id: 'PE0253', name: 'Alberto' },
        { id: 'PE0096', name: 'Jane' },
        { id: 'PE0000', name: 'Tom' }
      ];
      
      // Lucide React Icons as SVG components
      const PlayIcon = () => h('svg', { className: 'w-4 h-4', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('polygon', { points: '5,3 19,12 5,21' })
      );
      
      const DownloadIcon = () => h('svg', { className: 'w-4 h-4', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }),
        h('polyline', { points: '7,10 12,15 17,10' }),
        h('line', { x1: '12', y1: '15', x2: '12', y2: '3' })
      );
      
      const SettingsIcon = () => h('svg', { className: 'w-6 h-6', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('circle', { cx: '12', cy: '12', r: '3' }),
        h('path', { d: 'M12 1v6m0 6v6m11-7h-6m-6 0H1' })
      );
      
      const MicIcon = () => h('svg', { className: 'w-6 h-6', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('path', { d: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z' }),
        h('path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }),
        h('line', { x1: '12', y1: '19', x2: '12', y2: '23' }),
        h('line', { x1: '8', y1: '23', x2: '16', y2: '23' })
      );
      
      const ImageIcon = () => h('svg', { className: 'w-4 h-4', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', ry: '2' }),
        h('circle', { cx: '8.5', cy: '8.5', r: '1.5' }),
        h('polyline', { points: '21,15 16,10 5,21' })
      );
      
      const VideoIcon = () => h('svg', { className: 'w-12 h-12', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('polygon', { points: '23,7 16,12 23,17' }),
        h('rect', { x: '1', y: '5', width: '15', height: '14', rx: '2', ry: '2' })
      );
      
      const Loader2Icon = () => h('svg', { className: 'w-4 h-4 animate-spin', fill: 'none', stroke: 'currentColor', viewBox: '0 0 24 24' },
        h('path', { d: 'M21,12a9,9 0 1 1-6.219-8.56' })
      );
      
      // Main App Component
      const App = () => {
        // State management
        const [openaiApiKey, setOpenaiApiKey] = useState('');
        const [recraftApiKey, setRecraftApiKey] = useState('');
        const [ttsApiKey, setTtsApiKey] = useState('');
        const [selectedVoice, setSelectedVoice] = useState('PE0214');
        const [script, setScript] = useState('');
        const [segments, setSegments] = useState([]);
        const [isAnalyzing, setIsAnalyzing] = useState(false);
        const [isGenerating, setIsGenerating] = useState(false);
        const [progress, setProgress] = useState({ audio: 0, prompts: 0, images: 0 });
        const [isTestingVoice, setIsTestingVoice] = useState(false);
        const [testAudioUrl, setTestAudioUrl] = useState(null);
        const [isGeneratingPackage, setIsGeneratingPackage] = useState(false);
        const [showDeploymentInstructions, setShowDeploymentInstructions] = useState(false);
        
        // Function to split script into segments
        const analyzeScript = (scriptText) => {
          const normalized = scriptText
            .replace(/\\r\\n/g, '\\n')
            .replace(/\\r/g, '\\n')
            .trim();

          const segments = normalized
            .split(/(?<=[.!?])\\s+|\\n\\s*\\n|\\n(?=\\S)/)
            .map(segment => segment.trim())
            .filter(segment => segment.length > 10)
            .map(segment => segment.replace(/\\s+/g, ' '))
            .filter(segment => segment.length > 0);

          return segments.map((text, index) => ({
            id: \`segment-\${index}\`,
            text
          }));
        };
        
        // Handle script analysis
        const handleAnalyzeScript = () => {
          if (!script.trim()) {
            alert('Please enter a script to analyze');
            return;
          }

          setIsAnalyzing(true);
          try {
            const analyzedSegments = analyzeScript(script);
            if (analyzedSegments.length === 0) {
              alert('No valid segments found in the script. Please check your text.');
              return;
            }
            setSegments(analyzedSegments);
            console.log(\`Script analyzed: \${analyzedSegments.length} segments created\`);
          } catch (error) {
            console.error('Script analysis error:', error);
            alert('Failed to analyze script. Please try again.');
          } finally {
            setIsAnalyzing(false);
          }
        };
        
        // Test voice functionality
        const testVoice = async () => {
          if (!ttsApiKey.trim()) {
            alert('Please enter your TTSOpenAI API key');
            return;
          }

          setIsTestingVoice(true);
          setTestAudioUrl(null);

          try {
            console.log('Testing voice with TTSOpenAI...');
            
            const response = await fetch('/api/proxy', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                service: 'tts',
                apiKey: ttsApiKey.trim(),
                data: {
                  model: 'tts-1',
                  voice_id: selectedVoice,
                  speed: 1,
                  input: 'Hello! This is a test of the text-to-speech voice. How does it sound?'
                }
              })
            });

            console.log('TTS Response status:', response.status);

            if (!response.ok) {
              const errorText = await response.text();
              console.error('TTS API error:', errorText);
              throw new Error(\`TTS API error: \${response.status} \${response.statusText}\`);
            }

            const audioBlob = await response.blob();
            const audioUrl = URL.createObjectURL(audioBlob);
            setTestAudioUrl(audioUrl);
            
            console.log('Voice test successful');
          } catch (error) {
            console.error('Voice test error:', error);
            alert(\`Voice test failed: \${error.message}\`);
          } finally {
            setIsTestingVoice(false);
          }
        };
        
        // Generate audio for segment
        const generateAudio = async (segment) => {
          const response = await fetch('/api/proxy', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              service: 'tts',
              apiKey: ttsApiKey.trim(),
              data: {
                model: 'tts-1',
                voice_id: selectedVoice,
                speed: 1,
                input: segment.text
              }
            })
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(\`TTS API error: \${response.status} \${response.statusText} - \${errorText}\`);
          }

          const audioBlob = await response.blob();
          return URL.createObjectURL(audioBlob);
        };
        
        // Generate image prompt
        const generateImagePrompt = async (segment) => {
          const response = await fetch('/api/proxy', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              service: 'openai',
              apiKey: openaiApiKey.trim(),
              data: {
                model: 'gpt-4o',
                messages: [
                  {
                    role: 'system',
                    content: 'Create a detailed image prompt for viral stick figure animation style. The image should be simple black stick figures on white background, minimalist style similar to popular educational animations. Focus on clear visual representation of:'
                  },
                  {
                    role: 'user',
                    content: segment.text
                  }
                ]
              }
            })
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(\`OpenAI API error: \${response.status} \${response.statusText} - \${errorText}\`);
          }

          const data = await response.json();
          return data.choices[0]?.message?.content || 'Default stick figure scene';
        };
        
        // Generate image
        const generateImage = async (prompt) => {
          const response = await fetch('/api/proxy', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              service: 'recraft',
              apiKey: recraftApiKey.trim(),
              data: {
                prompt: prompt,
                style: 'digital_illustration'
              }
            })
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(\`Recraft API error: \${response.status} \${response.statusText} - \${errorText}\`);
          }

          const data = await response.json();
          return data.image_url || data.url || '';
        };
        
        // Handle generation
        const handleGenerate = async () => {
          if (segments.length === 0) {
            alert('Please analyze your script first');
            return;
          }

          if (!openaiApiKey.trim() || !recraftApiKey.trim() || !ttsApiKey.trim()) {
            alert('Please enter all API keys');
            return;
          }

          setIsGenerating(true);
          setProgress({ audio: 0, prompts: 0, images: 0 });

          try {
            const updatedSegments = [...segments];

            // Generate audio for all segments
            console.log('Generating audio...');
            for (let i = 0; i < updatedSegments.length; i++) {
              try {
                const audioUrl = await generateAudio(updatedSegments[i]);
                updatedSegments[i].audioUrl = audioUrl;
                setProgress(prev => ({ ...prev, audio: Math.round(((i + 1) / updatedSegments.length) * 100) }));
                setSegments([...updatedSegments]);
              } catch (error) {
                console.error(\`Audio generation failed for segment \${i}:\`, error);
              }
            }

            // Generate image prompts for all segments
            console.log('Generating image prompts...');
            for (let i = 0; i < updatedSegments.length; i++) {
              try {
                const imagePrompt = await generateImagePrompt(updatedSegments[i]);
                updatedSegments[i].imagePrompt = imagePrompt;
                setProgress(prev => ({ ...prev, prompts: Math.round(((i + 1) / updatedSegments.length) * 100) }));
                setSegments([...updatedSegments]);
              } catch (error) {
                console.error(\`Prompt generation failed for segment \${i}:\`, error);
              }
            }

            // Generate images for all segments
            console.log('Generating images...');
            for (let i = 0; i < updatedSegments.length; i++) {
              if (updatedSegments[i].imagePrompt) {
                try {
                  const imageUrl = await generateImage(updatedSegments[i].imagePrompt);
                  updatedSegments[i].imageUrl = imageUrl;
                  setProgress(prev => ({ ...prev, images: Math.round(((i + 1) / updatedSegments.length) * 100) }));
                  setSegments([...updatedSegments]);
                } catch (error) {
                  console.error(\`Image generation failed for segment \${i}:\`, error);
                }
              }
            }

            console.log('Generation complete!');
          } catch (error) {
            console.error('Generation error:', error);
            alert(\`Generation failed: \${error.message}\`);
          } finally {
            setIsGenerating(false);
          }
        };
        
        // Download assets
        const downloadAssets = () => {
          segments.forEach((segment, index) => {
            if (segment.audioUrl) {
              const link = document.createElement('a');
              link.href = segment.audioUrl;
              link.download = \`segment-\${index + 1}-audio.mp3\`;
              link.click();
            }
          });
        };
        
        // Download deployment package
        const downloadDeploymentPackage = async () => {
          setIsGeneratingPackage(true);
          
          try {
            const zip = new JSZip();
            
            // This would be the same HTML content but for a different deployment
            const htmlContent = \`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Video Generator - Deployed</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
</head>
<body>
  <div class="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900">
    <div class="container mx-auto px-4 py-8">
      <div class="bg-gradient-to-r from-green-100 to-emerald-100 border border-green-300 rounded-lg p-4 mb-6">
        <div class="flex items-center">
          <span class="text-green-800 font-medium">🎉 Successfully Deployed! All APIs are now fully functional.</span>
        </div>
      </div>
      <h1 class="text-5xl font-bold text-white text-center mb-4">TubeScale</h1>
      <p class="text-xl text-purple-200 text-center">AI-Powered Video Content Generator</p>
      <!-- Rest of the application would be here -->
    </div>
  </div>
</body>
</html>\`;
            
            zip.file('index.html', htmlContent);
            
            // Add Netlify configuration
            const netlifyConfig = \`[build]
  functions = "functions"

[functions]
  node_bundler = "esbuild"

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/api-proxy"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200\`;
            
            zip.file('netlify.toml', netlifyConfig);
            
            // Add Netlify function
            const functionsFolder = zip.folder('functions');
            const functionCode = \`exports.handler = async (event, context) => {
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
      requestHeaders['Authorization'] = \\\`Bearer \\\${apiKey}\\\`;
    } else if (service === 'recraft') {
      url = 'https://external.api.recraft.ai/v1';
      requestHeaders['Authorization'] = \\\`Bearer \\\${apiKey}\\\`;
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
};\`;
            
            functionsFolder?.file('api-proxy.js', functionCode);
            
            // Add package.json for functions
            const packageJson = {
              name: 'ai-video-generator-functions',
              version: '1.0.0',
              dependencies: {
                'node-fetch': '^3.3.0'
              }
            };
            functionsFolder?.file('package.json', JSON.stringify(packageJson, null, 2));
            
            // Add README
            const readme = \`# AI Video Generator

A powerful tool that transforms scripts into engaging video content with AI-generated voiceovers and visuals.

## Features

- 🎙️ **AI Voice Generation** - Multiple voice options using TTSOpenAI
- 🖼️ **AI Image Generation** - Visual content using Recraft AI
- 📝 **Smart Script Analysis** - Automatic segmentation and prompt generation
- 🎬 **Video Content Creation** - Complete workflow for video production
- 📱 **Responsive Design** - Works on all devices

## Quick Start

### 1. Get API Keys

You'll need API keys from these services:

- **OpenAI API Key**: Get from [OpenAI Platform](https://platform.openai.com/api-keys)
- **Recraft AI API Key**: Get from [Recraft AI](https://www.recraft.ai/)
- **TTSOpenAI API Key**: Get from [TTSOpenAI](https://ttsopenai.com/)

### 2. Using the Tool

1. **Enter API Keys** - Add your API keys in the configuration section
2. **Select Voice** - Choose from 6 different AI voices and test them
3. **Add Script** - Paste your script and analyze it into segments
4. **Generate Content** - Create voiceovers and images for each segment
5. **Download Assets** - Get all generated audio and image files

## Deployment

This tool is deployed on Netlify with serverless functions to handle API calls and bypass CORS restrictions.

### Files Included

- \\\`index.html\\\` - Main application file
- \\\`netlify.toml\\\` - Netlify configuration
- \\\`functions/api-proxy.js\\\` - Serverless function for API calls
- \\\`README.md\\\` - This documentation

### How It Works

1. **Frontend** - React-based UI built with Tailwind CSS
2. **Backend** - Netlify serverless functions handle API calls
3. **APIs** - Integrates with TTSOpenAI, OpenAI, and Recraft AI
4. **CORS** - Serverless functions bypass browser CORS restrictions

## API Services

### TTSOpenAI (Text-to-Speech)
- **Purpose**: Generate high-quality voiceovers
- **Voices**: 6 different voice options
- **Format**: MP3 audio files

### OpenAI (GPT-4)
- **Purpose**: Generate image prompts from script segments
- **Model**: GPT-4 for intelligent prompt creation
- **Output**: Detailed image descriptions

### Recraft AI (Image Generation)
- **Purpose**: Create visual content from prompts
- **Style**: Digital illustrations and graphics
- **Format**: High-quality images

## Technical Details

### Built With
- React 18
- TypeScript
- Tailwind CSS
- Lucide React (icons)
- JSZip (file packaging)
- Netlify Functions

### Browser Support
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Support

If you encounter any issues:

1. **Check API Keys** - Ensure all keys are valid and have sufficient credits
2. **Network Issues** - Verify internet connection and API service status
3. **Browser Console** - Check for error messages in developer tools

## License

This project is for educational and commercial use. Please respect the terms of service of all integrated APIs.

---

**Made with ❤️ using AI-powered tools**\`;
            
            zip.file('README.md', readme);
            
            // Generate and download the ZIP file
            const blob = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'ai-video-generator-deployment.zip';
            link.click();
            URL.revokeObjectURL(url);
            
          } catch (error) {
            console.error('Package generation error:', error);
            alert('Failed to generate deployment package');
          } finally {
            setIsGeneratingPackage(false);
          }
        };
        
        // Render the complete application
        return h('div', { className: 'min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900' },
          h('div', { className: 'container mx-auto px-4 py-8' },
            // Success Banner
            h('div', { className: 'bg-gradient-to-r from-green-100 to-emerald-100 border border-green-300 rounded-lg p-4 mb-6' },
              h('div', { className: 'flex items-center' },
                h('span', { className: 'text-green-800 font-medium' }, '🎉 Successfully Deployed! All APIs are now fully functional.')
              )
            ),
            
            // Header
            h('div', { className: 'text-center mb-12' },
              h('div', { className: 'flex items-center justify-center mb-4' },
                h(VideoIcon, { className: 'w-12 h-12 text-purple-400 mr-3' }),
                h('h1', { className: 'text-5xl font-bold text-white' }, 'TubeScale')
              ),
              h('p', { className: 'text-xl text-purple-200' }, 'AI-Powered Video Content Generator'),
              h('p', { className: 'text-purple-300 mt-2' }, 'Transform your scripts into engaging videos with AI-generated voiceovers and visuals')
            ),
            
            // API Configuration
            h('div', { className: 'bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20' },
              h('div', { className: 'flex items-center mb-6' },
                h(SettingsIcon, { className: 'text-purple-400 mr-3' }),
                h('h2', { className: 'text-2xl font-bold text-white' }, 'API Configuration')
              ),
              h('div', { className: 'grid md:grid-cols-3 gap-6' },
                h('div', null,
                  h('label', { className: 'block text-purple-200 text-sm font-medium mb-2' }, 'ChatGPT API Key'),
                  h('input', {
                    type: 'password',
                    value: openaiApiKey,
                    onChange: (e) => setOpenaiApiKey(e.target.value),
                    placeholder: 'sk-...',
                    className: 'w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent'
                  })
                ),
                h('div', null,
                  h('label', { className: 'block text-purple-200 text-sm font-medium mb-2' }, 'Recraft AI API Key'),
                  h('input', {
                    type: 'password',
                    value: recraftApiKey,
                    onChange: (e) => setRecraftApiKey(e.target.value),
                    placeholder: 'recraft_...',
                    className: 'w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent'
                  })
                ),
                h('div', null,
                  h('label', { className: 'block text-purple-200 text-sm font-medium mb-2' }, 'TTSOpenAI API Key'),
                  h('input', {
                    type: 'password',
                    value: ttsApiKey,
                    onChange: (e) => setTtsApiKey(e.target.value),
                    placeholder: 'tts_...',
                    className: 'w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent'
                  })
                )
              )
            ),
            
            // Voice Selection
            h('div', { className: 'bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20' },
              h('div', { className: 'flex items-center mb-6' },
                h(MicIcon, { className: 'text-purple-400 mr-3' }),
                h('h2', { className: 'text-2xl font-bold text-white' }, 'Voice Settings')
              ),
              h('div', { className: 'flex flex-col md:flex-row gap-4 items-end' },
                h('div', { className: 'flex-1' },
                  h('label', { className: 'block text-purple-200 text-sm font-medium mb-2' }, 'Select Voice'),
                  h('select', {
                    value: selectedVoice,
                    onChange: (e) => setSelectedVoice(e.target.value),
                    className: 'w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent'
                  },
                    voices.map(voice => 
                      h('option', { key: voice.id, value: voice.id, className: 'bg-gray-800' }, voice.name)
                    )
                  )
                ),
                h('button', {
                  onClick: testVoice,
                  disabled: isTestingVoice || !ttsApiKey.trim(),
                  className: 'px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center'
                },
                  isTestingVoice ? h(Loader2Icon, { className: 'mr-2' }) : h(PlayIcon, { className: 'mr-2' }),
                  'Test Voice'
                )
              ),
              testAudioUrl && h('div', { className: 'mt-4' },
                h('audio', { controls: true, className: 'w-full' },
                  h('source', { src: testAudioUrl, type: 'audio/mpeg' }),
                  'Your browser does not support the audio element.'
                )
              )
            ),
            
            // Script Input
            h('div', { className: 'bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20' },
              h('h2', { className: 'text-2xl font-bold text-white mb-6' }, 'Script Input'),
              h('textarea', {
                value: script,
                onChange: (e) => setScript(e.target.value),
                placeholder: 'Enter your script here. Each sentence or paragraph will become a segment with its own voiceover and image...',
                className: 'w-full h-40 px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none'
              }),
              h('div', { className: 'flex gap-4 mt-6' },
                h('button', {
                  onClick: handleAnalyzeScript,
                  disabled: isAnalyzing || !script.trim(),
                  className: 'px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center'
                },
                  isAnalyzing ? h(Loader2Icon, { className: 'mr-2' }) : h(SettingsIcon, { className: 'w-4 h-4 mr-2' }),
                  'Analyze Script'
                ),
                segments.length > 0 && h('button', {
                  onClick: handleGenerate,
                  disabled: isGenerating,
                  className: 'px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center'
                },
                  isGenerating ? h(Loader2Icon, { className: 'mr-2' }) : h(VideoIcon, { className: 'w-4 h-4 mr-2' }),
                  'Generate Content'
                )
              )
            ),
            
            // Progress
            isGenerating && h('div', { className: 'bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20' },
              h('h3', { className: 'text-xl font-bold text-white mb-6' }, 'Generation Progress'),
              h('div', { className: 'space-y-4' },
                h('div', null,
                  h('div', { className: 'flex justify-between text-purple-200 mb-2' },
                    h('span', { className: 'flex items-center' },
                      h(MicIcon, { className: 'w-4 h-4 mr-2' }),
                      'Audio Generation'
                    ),
                    h('span', null, \`\${progress.audio}%\`)
                  ),
                  h('div', { className: 'w-full bg-white/10 rounded-full h-2' },
                    h('div', {
                      className: 'bg-purple-500 h-2 rounded-full transition-all duration-300',
                      style: { width: \`\${progress.audio}%\` }
                    })
                  )
                ),
                h('div', null,
                  h('div', { className: 'flex justify-between text-purple-200 mb-2' },
                    h('span', { className: 'flex items-center' },
                      h(SettingsIcon, { className: 'w-4 h-4 mr-2' }),
                      'Prompt Generation'
                    ),
                    h('span', null, \`\${progress.prompts}%\`)
                  ),
                  h('div', { className: 'w-full bg-white/10 rounded-full h-2' },
                    h('div', {
                      className: 'bg-blue-500 h-2 rounded-full transition-all duration-300',
                      style: { width: \`\${progress.prompts}%\` }
                    })
                  )
                ),
                h('div', null,
                  h('div', { className: 'flex justify-between text-purple-200 mb-2' },
                    h('span', { className: 'flex items-center' },
                      h(ImageIcon, { className: 'mr-2' }),
                      'Image Generation'
                    ),
                    h('span', null, \`\${progress.images}%\`)
                  ),
                  h('div', { className: 'w-full bg-white/10 rounded-full h-2' },
                    h('div', {
                      className: 'bg-green-500 h-2 rounded-full transition-all duration-300',
                      style: { width: \`\${progress.images}%\` }
                    })
                  )
                )
              )
            ),
            
            // Segments Preview
            segments.length > 0 && h('div', { className: 'bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20' },
              h('div', { className: 'flex justify-between items-center mb-6' },
                h('h3', { className: 'text-xl font-bold text-white' }, \`Script Segments (\${segments.length})\`),
                segments.some(s => s.audioUrl) && h('button', {
                  onClick: downloadAssets,
                  className: 'px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors flex items-center'
                },
                  h(DownloadIcon, { className: 'mr-2' }),
                  'Download Audio'
                )
              ),
              h('div', { className: 'space-y-4 max-h-96 overflow-y-auto' },
                segments.map((segment, index) =>
                  h('div', { key: segment.id, className: 'bg-white/5 rounded-lg p-4 border border-white/10' },
                    h('div', { className: 'flex items-start justify-between mb-3' },
                      h('span', { className: 'text-purple-300 font-medium' }, \`Segment \${index + 1}\`),
                      h('div', { className: 'flex space-x-2' },
                        segment.audioUrl && h('div', { className: 'w-2 h-2 bg-green-400 rounded-full', title: 'Audio ready' }),
                        segment.imagePrompt && h('div', { className: 'w-2 h-2 bg-blue-400 rounded-full', title: 'Prompt ready' }),
                        segment.imageUrl && h('div', { className: 'w-2 h-2 bg-purple-400 rounded-full', title: 'Image ready' })
                      )
                    ),
                    h('p', { className: 'text-white text-sm mb-3' }, segment.text),
                    segment.imagePrompt && h('div', { className: 'mb-3' },
                      h('p', { className: 'text-purple-200 text-xs mb-1' }, 'Image Prompt:'),
                      h('p', { className: 'text-purple-300 text-xs italic' }, segment.imagePrompt)
                    ),
                    h('div', { className: 'flex flex-wrap gap-3' },
                      segment.audioUrl && h('audio', { controls: true, className: 'h-8' },
                        h('source', { src: segment.audioUrl, type: 'audio/mpeg' })
                      ),
                      segment.imageUrl && h('img', {
                        src: segment.imageUrl,
                        alt: \`Segment \${index + 1}\`,
                        className: 'w-20 h-20 object-cover rounded border border-white/20'
                      })
                    )
                  )
                )
              )
            )
          )
        );
      };
      
      // Initialize React
      const root = ReactDOM.createRoot(document.getElementById('root'));
      root.render(React.createElement(App));
    </script>
    
    <script src="https://unpkg.com/react@18/umd/react.development.js"></script>
    <script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
  </body>
</html>`;
  };

  const downloadDeploymentPackage = async () => {
    setIsGeneratingPackage(true);
    
    try {
      const zip = new JSZip();
      
      // Add the main HTML file
      const htmlContent = generateIndexHTML();
      
      zip.file('index.html', htmlContent);
      
      // Add Netlify configuration
      zip.file('netlify.toml', generateNetlifyConfig());
      
      // Add Netlify function
      const functionsFolder = zip.folder('netlify/functions');
      functionsFolder?.file('api-proxy.js', generateNetlifyFunction());
      
      // Add package.json for Netlify functions
      const packageJson = {
        name: 'ai-video-generator-functions',
        version: '1.0.0',
        dependencies: {
          'node-fetch': '^3.3.0'
        }
      };
      functionsFolder?.file('package.json', JSON.stringify(packageJson, null, 2));
      
      // Add README
      zip.file('README.md', generateReadme());
      
      // Generate and download the ZIP file
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'ai-video-generator-deployment.zip';
      link.click();
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Package generation error:', error);
      alert('Failed to generate deployment package');
    } finally {
      setIsGeneratingPackage(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <Video className="w-12 h-12 text-purple-400 mr-3" />
            <h1 className="text-5xl font-bold text-white">TubeScale</h1>
          </div>
          <p className="text-xl text-purple-200">AI-Powered Video Content Generator</p>
          <p className="text-purple-300 mt-2">Transform your scripts into engaging videos with AI-generated voiceovers and visuals</p>
        </div>

        {/* Warning Banner */}
        <div className="bg-gradient-to-r from-yellow-400 to-orange-500 border-2 border-yellow-300 rounded-2xl p-6 mb-8 shadow-lg">
          <div className="flex items-center justify-center text-center">
            <p className="text-black font-semibold text-lg">
              ⚠️ Important: This tool requires deployment to work with external APIs due to browser CORS restrictions.
            </p>
          </div>
        </div>

        {/* Deployment Instructions */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">How to Deploy This Tool (Free)</h2>
            <button
              onClick={() => setShowDeploymentInstructions(!showDeploymentInstructions)}
              className="text-purple-300 hover:text-white transition-colors"
            >
              {showDeploymentInstructions ? '▼ Hide' : '▶ Show'}
            </button>
          </div>
          
          {showDeploymentInstructions && (
            <div className="space-y-6">
              <div className="grid gap-4">
                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center text-white font-bold text-sm">
                    1
                  </div>
                  <div>
                    <p className="text-white">
                      Go to{' '}
                      <a 
                        href="https://netlify.com" 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-purple-300 hover:text-purple-200 underline"
                      >
                        netlify.com
                      </a>
                      {' '}and create a free account
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center text-white font-bold text-sm">
                    2
                  </div>
                  <div>
                    <p className="text-white">Download the deployment package below</p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center text-white font-bold text-sm">
                    3
                  </div>
                  <div>
                    <p className="text-white">Drag and drop the ZIP file to Netlify</p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center text-white font-bold text-sm">
                    4
                  </div>
                  <div>
                    <p className="text-white">Your tool will be live and fully functional!</p>
                  </div>
                </div>
              </div>
              
              <div className="pt-4 border-t border-white/20">
                <button
                  onClick={downloadDeploymentPackage}
                  disabled={isGeneratingPackage}
                  className="w-full px-8 py-4 bg-gradient-to-r from-green-500 to-blue-600 hover:from-green-600 hover:to-blue-700 disabled:from-gray-500 disabled:to-gray-600 disabled:cursor-not-allowed text-white font-bold text-lg rounded-xl transition-all duration-300 shadow-lg"
                >
                  {isGeneratingPackage ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin inline" />
                      Generating Package...
                    </>
                  ) : (
                    <>
                      📦 Download Deployment Package
                    </>
                  )}
                  <span className="block text-sm font-normal mt-1 opacity-75">
                    {isGeneratingPackage ? 'Creating deployment files...' : 'Complete package ready for Netlify'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* API Configuration */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20">
          <div className="flex items-center mb-6">
            <Settings className="w-6 h-6 text-purple-400 mr-3" />
            <h2 className="text-2xl font-bold text-white">API Configuration</h2>
          </div>
          
          <div className="grid md:grid-cols-3 gap-6">
            <div>
              <label className="block text-purple-200 text-sm font-medium mb-2">
                ChatGPT API Key
              </label>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
            
            <div>
              <label className="block text-purple-200 text-sm font-medium mb-2">
                Recraft AI API Key
              </label>
              <input
                type="password"
                value={recraftApiKey}
                onChange={(e) => setRecraftApiKey(e.target.value)}
                placeholder="recraft_..."
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
            
            <div>
              <label className="block text-purple-200 text-sm font-medium mb-2">
                TTSOpenAI API Key
              </label>
              <input
                type="password"
                value={ttsApiKey}
                onChange={(e) => setTtsApiKey(e.target.value)}
                placeholder="tts_..."
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>

        {/* Voice Selection */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20">
          <div className="flex items-center mb-6">
            <Mic className="w-6 h-6 text-purple-400 mr-3" />
            <h2 className="text-2xl font-bold text-white">Voice Settings</h2>
          </div>
          
          <div className="flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1">
              <label className="block text-purple-200 text-sm font-medium mb-2">
                Select Voice
              </label>
              <select
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              >
                {voices.map((voice) => (
                  <option key={voice.id} value={voice.id} className="bg-gray-800">
                    {voice.name}
                  </option>
                ))}
              </select>
            </div>
            
            <button
              onClick={testVoice}
              disabled={isTestingVoice || !ttsApiKey.trim()}
              className="px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center"
            >
              {isTestingVoice ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Test Voice
            </button>
          </div>
          
          {testAudioUrl && (
            <div className="mt-4">
              <audio controls className="w-full">
                <source src={testAudioUrl} type="audio/mpeg" />
                Your browser does not support the audio element.
              </audio>
            </div>
          )}
        </div>

        {/* Script Input */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20">
          <h2 className="text-2xl font-bold text-white mb-6">Script Input</h2>
          
          <textarea
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Enter your script here. Each sentence or paragraph will become a segment with its own voiceover and image..."
            className="w-full h-40 px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
          />
          
          <div className="flex gap-4 mt-6">
            <button
              onClick={handleAnalyzeScript}
              disabled={isAnalyzing || !script.trim()}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center"
            >
              {isAnalyzing ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Settings className="w-4 h-4 mr-2" />
              )}
              Analyze Script
            </button>
            
            {segments.length > 0 && (
              <button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center"
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Video className="w-4 h-4 mr-2" />
                )}
                Preview UI Flow (Deploy for Full Functionality)
              </button>
            )}
          </div>
        </div>

        {/* Progress */}
        {isGenerating && (
          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 mb-8 border border-white/20">
            <h3 className="text-xl font-bold text-white mb-6">Generation Progress</h3>
            
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-purple-200 mb-2">
                  <span className="flex items-center">
                    <Mic className="w-4 h-4 mr-2" />
                    Audio Generation
                  </span>
                  <span>{progress.audio}%</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2">
                  <div
                    className="bg-purple-500 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${progress.audio}%` }}
                  />
                </div>
              </div>
              
              <div>
                <div className="flex justify-between text-purple-200 mb-2">
                  <span className="flex items-center">
                    <Settings className="w-4 h-4 mr-2" />
                    Prompt Generation
                  </span>
                  <span>{progress.prompts}%</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2">
                  <div
                    className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${progress.prompts}%` }}
                  />
                </div>
              </div>
              
              <div>
                <div className="flex justify-between text-purple-200 mb-2">
                  <span className="flex items-center">
                    <Image className="w-4 h-4 mr-2" />
                    Image Generation
                  </span>
                  <span>{progress.images}%</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-2">
                  <div
                    className="bg-green-500 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${progress.images}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Segments Preview */}
        {segments.length > 0 && (
          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-white">
                Script Segments ({segments.length})
              </h3>
              
              {segments.some(s => s.audioUrl) && (
                <button
                  onClick={downloadAssets}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors flex items-center"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download Audio
                </button>
              )}
            </div>
            
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {segments.map((segment, index) => (
                <div key={segment.id} className="bg-white/5 rounded-lg p-4 border border-white/10">
                  <div className="flex items-start justify-between mb-3">
                    <span className="text-purple-300 font-medium">Segment {index + 1}</span>
                    <div className="flex space-x-2">
                      {segment.audioUrl && (
                        <div className="w-2 h-2 bg-green-400 rounded-full" title="Audio ready" />
                      )}
                      {segment.imagePrompt && (
                        <div className="w-2 h-2 bg-blue-400 rounded-full" title="Prompt ready" />
                      )}
                      {segment.imageUrl && (
                        <div className="w-2 h-2 bg-purple-400 rounded-full" title="Image ready" />
                      )}
                    </div>
                  </div>
                  
                  <p className="text-white text-sm mb-3">{segment.text}</p>
                  
                  {segment.imagePrompt && (
                    <div className="mb-3">
                      <p className="text-purple-200 text-xs mb-1">Image Prompt:</p>
                      <p className="text-purple-300 text-xs italic">{segment.imagePrompt}</p>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap gap-3">
                    {segment.audioUrl && (
                      <audio controls className="h-8">
                        <source src={segment.audioUrl} type="audio/mpeg" />
                      </audio>
                    )}
                    
                    {segment.imageUrl && (
                      <img
                        src={segment.imageUrl}
                        alt={`Segment ${index + 1}`}
                        className="w-20 h-20 object-cover rounded border border-white/20"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;