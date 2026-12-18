import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { supabase } from './lib/supabaseClient';
import './index.css';

supabase.auth.getSession().then(({ error }) => {
  if (error) {
    console.error('Supabase connection error:', error.message);
  } else {
    console.log('Supabase connected successfully!');
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
