/* GRO MONITOR TERRITORIAL MT2
   Configuração de conexão Supabase
*/

"use strict";

const SUPABASE_URL =
  "https://owkfjhxrgpabhbaikerq.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable__u6F8dHhs9HNAVjierWGIQ_DelCZ2tx";

window.supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

console.log("Conexão Supabase preparada.");
