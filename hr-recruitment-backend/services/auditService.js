const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase admin client for system audit logging
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim();

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

async function logSystemAudit(performedBy, actionType, entityType, entityId, details) {
  try {
    const { error } = await supabase
      .from('system_audits')
      .insert([{
        performed_by: performedBy,
        action_type: actionType,
        entity_type: entityType,
        entity_id: entityId,
        details: details
      }]);
    if (error) {
      console.error(">>> [SYSTEM AUDIT] Error inserting system audit:", error);
    }
  } catch (err) {
    console.error(">>> [SYSTEM AUDIT] Exception in logSystemAudit:", err);
  }
}

module.exports = { logSystemAudit };
