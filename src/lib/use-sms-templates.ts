import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { resolveSmsTemplates, type SmsTemplates } from "@/lib/sms-templates";

const KEY = ["sms-templates"];

/** লগইন করা অ্যাডমিনের সেভ করা SMS ফরম্যাট (না থাকলে ডিফল্ট) */
export function useSmsTemplates() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return resolveSmsTemplates(data.user?.user_metadata?.sms_templates);
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useSaveSmsTemplates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (templates: SmsTemplates) => {
      const { error } = await supabase.auth.updateUser({ data: { sms_templates: templates } });
      if (error) throw error;
      return templates;
    },
    onSuccess: (t) => qc.setQueryData(KEY, t),
  });
}
