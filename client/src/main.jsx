import { supabase } from './lib/supabaseClient';
supabase.auth.getSession().then(({ data, error }) => {
  if (error) {
    console.error('Connection error:', error.message);
  } else {
    console.log('Supabase connected successfully!');
  }
});
