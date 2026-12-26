/* CropGuard — offline-first ONNX Runtime Web + optional Cloud Gemini Vision, with EN/AM support */
(function () {
  "use strict";

  const MODEL_BASE = "/models/plantvillage-mobilenetv3";
  const IMAGENET_MEAN = [0.485, 0.456, 0.406];
  const IMAGENET_STD = [0.229, 0.224, 0.225];
  const DB_NAME = "cropguard-db";
  const DB_VERSION = 1;

  const I18N = {
    en: {
      subtitle: "Tomato & Potato Disease Check",
      settings: "Settings",
      tab_scan: "Diagnose",
      tab_survey: "Field Survey",
      tab_drone: "Drone & Node",
      tab_guide: "Disease Guide",
      drone_title: "Drone Canopy Check & ESP32 Node",
      drone_sub: "Two-tier scouting for budget FPV drones (like YDJA D73): find stressed zones from above, then walk there for close-up leaf checks.",
      drone_h: "1. Aerial / FPV Canopy Check (ExG)",
      drone_note: "Splits a top-down snapshot into a 4×3 grid and computes Excess Green (ExG = 2g − r − b) offline to spot yellowing or bare patches. Does not replace close-up leaf diagnosis.",
      dr_pick: "Choose drone snapshot",
      dr_empty: "No snapshot loaded. Fly manually at 3–5 m, save a still frame looking down at crop rows, and load it here.",
      dr_flagged: (zones) => `Walk to check zones: ${zones.join(", ")} — take close-up leaf photos in shade.`,
      dr_even: "No strongly stressed zone stood out relative to the rest of this frame.",
      dr_legend: "Red = lower greenness (stress/bare/yellowing), amber = watch, green = healthy canopy.",
      node_h: "2. ESP32 Field Node & Blight Risk",
      node_loading: "Loading ESP32 sensor status...",
      node_none: "No ESP32 readings received yet. Click 'Send test reading' to preview closed-loop blight risk + irrigation control.",
      node_refresh: "Refresh readings",
      node_sim: "Send test reading",
      node_hint: "Firmware is included at esp32/automated_farmers_system.ino (posts to /api/telemetry and adjusts irrigation_mode from Smith Period blight risk).",
      node_temp: "Temperature",
      node_hum: "Humidity",
      node_soil: "Soil moisture",
      node_solar: "Solar / pump",
      node_risk: "Blight risk (Smith Period)",
      node_irr: "Irrigation mode",
      node_rh_hrs: "Hours RH ≥ 90% (24h)",
      node_sim_sent: "Test reading sent to /api/telemetry.",
      tab_queue: "Sync Queue",
      tab_history: "History",
      survey_title: "Field Survey (Multi-Photo)",
      survey_sub: "Based on FAO/IPM scouting: walk a W-pattern, sample lower and upper leaves, and run all photos offline.",
      survey_setup_h: "1. Field size & sampling plan",
      sv_size_lbl: "Field size",
      sv_unit_lbl: "Unit",
      unit_ha: "Hectare (ha)",
      unit_timad: "Timad (~0.25 ha)",
      unit_m2: "Square meters (m²)",
      sv_goal_lbl: "Survey type",
      sv_goal_std: "Standard FAO survey (up to 50 photos/ha)",
      sv_goal_quick: "Quick spot-check (10–20 photos/ha)",
      sv_howto_h: "How to take each photo",
      sv_how_1: "Skip the outer 3–5 meters (edges catch dust and wind drift).",
      sv_how_2: "Walk evenly along the route. Check wet, shaded, or low pockets too.",
      sv_how_3: "At each stop take 1 lower leaf (soil-splash diseases) and 1 mid/upper leaf (blight, virus, mites).",
      sv_how_4: "Include a leaf underside shot if you see dark blotches or suspect late blight or mites.",
      sv_how_5: "Hold the leaf in soft shade against a plain background (notebook, cloth, or palm) so offline AI stays accurate.",
      sv_ref_h: "Reference table (FAO / extension guide)",
      tbl_area: "Area",
      tbl_route: "Route",
      tbl_stops: "Stops",
      tbl_photos: "Photos",
      tbl_small: "< 0.25 ha (< 1 timad)",
      tbl_half: "0.25–0.5 ha (1–2 timad)",
      tbl_one: "0.5–1.0 ha (2–4 timad)",
      tbl_large: "> 1.0 ha",
      tbl_blocks: "1 ha blocks",
      route_x_short: "X-pattern",
      route_w_short: "W-pattern",
      route_x_title: "X-pattern scouting path (small plot — avoid outer 3 m)",
      route_w_title: "W-pattern scouting path (skip outer 3–5 m border rows)",
      survey_batch_h: "2. Add photos & run survey",
      sv_btn_cam: "Add stop photo",
      sv_btn_multi: "Add multiple files",
      sv_btn_run: "Analyze all offline",
      sv_btn_clear: "Clear list",
      sv_stop_lbl: "Stop",
      sv_lower: "lower leaf",
      sv_upper: "upper leaf",
      sv_photos_word: "photos",
      sv_plan_blocks: (b) => `Split into ${b} block(s) of ~1 ha each.`,
      sv_plan_main: (stops, perStop, total) => `${stops} stops × ${perStop} leaf photo(s) = ${total} photos`,
      sv_plan_sub: (areaHa, route) => `Field area: ${areaHa} ha · Route: ${route}`,
      sv_need_more: (n) => `${n} more recommended`,
      sv_target_met: "Target reached",
      sv_analyzing: (i, n) => `Analyzing photo ${i} of ${n} offline (0 KB sent)...`,
      sv_done_status: (n, ms) => `Finished ${n} photos offline in ${(ms / 1000).toFixed(1)} s (0 KB sent).`,
      sv_incidence: "Disease incidence",
      sv_healthy_pct: "Healthy",
      sv_unsure: "Needs cloud",
      sv_lb_alert: "URGENT: Late blight detected. In FAO/IPM scouting, even 1 confirmed late blight photo warrants immediate action across the field and warning nearby tomato/potato farmers.",
      sv_high_alert: "High disease incidence (20% or more of sampled leaves). Plan field-wide treatment right away.",
      sv_mod_alert: "Moderate incidence detected. Remove infected lower leaves and protect unaffected rows.",
      sv_low_alert: "Low incidence. Spot-treat or remove affected leaves and re-check in 3–5 days.",
      sv_all_ok: "No diseases detected across sampled leaves. Keep monitoring after rain or fog.",
      sv_breakdown_h: "Breakdown",
      sv_col_cond: "Condition",
      sv_col_count: "Count",
      sv_col_pct: "%",
      sv_queue_unsure: (n) => `Queue ${n} uncertain photo(s) for cloud`,
      sv_save_report: "Save report to history",
      sv_report_saved: "Survey report saved to history.",
      sv_queued_n: (n) => `Added ${n} uncertain photo(s) to sync queue.`,
      mode_heading: "Mode",
      mode_auto_title: "Auto (local first)",
      mode_auto_desc: "Checks on device with 0 KB data; suggests cloud if unsure.",
      mode_local_title: "Offline / Local only",
      mode_local_desc: "Runs on this device without internet.",
      mode_cloud_title: "Cloud",
      mode_cloud_desc: "Sends compressed photo. Better for field scenes, fruit, and tubers.",
      photo_heading: "Photo",
      drop_title: "Select or drop a leaf, fruit, or tuber photo",
      drop_sub: "One clear leaf in shade works best for offline mode",
      btn_camera: "Take photo",
      btn_upload: "Choose file",
      btn_analyze: "Check crop",
      btn_analyze_local: "Check offline",
      btn_analyze_cloud: "Send to cloud",
      photo_tip: "Tip: hold steady, avoid harsh sun glare, and fill the frame with one leaf or damaged area.",
      offline_prompt: "Save offline model (6.1 MB) for no-signal use.",
      offline_downloading: "Downloading...",
      offline_saved: "Offline model saved on this device.",
      offline_saved_btn: "Saved",
      offline_loaded_mem: "Model loaded. Refresh once to pin offline cache.",
      btn_cache_offline: "Download for offline",
      result_heading: "Result",
      empty_intro: "Upload or take a photo to check for common tomato and potato diseases.",
      covers_tomato: "<strong>Tomato:</strong> Late blight, early blight, bacterial spot, septoria leaf spot, leaf mold, target spot, spider mites, TYLCV, mosaic virus, healthy.",
      covers_potato: "<strong>Potato:</strong> Late blight, early blight, healthy.",
      loading_local: "Checking photo locally...",
      loading_local_sub: "0 KB sent.",
      loading_cloud: "Sending compressed photo to cloud...",
      loading_cloud_sub: "Resized to save mobile data.",
      disclaimer: "Note: This tool gives screening advice only. For severe outbreaks (especially late blight) or before using strong pesticides, confirm with your local agricultural extension officer.",
      guide_title: "Disease Guide",
      guide_sub: "Available offline. Compare symptoms and low-cost treatments.",
      filter_all: "All",
      filter_tomato: "Tomato",
      filter_potato: "Potato",
      filter_urgent: "Urgent",
      filter_healthy: "Healthy",
      queue_title: "Sync Queue",
      queue_sub: "Photos saved while offline. Upload them to Cloud when you have signal.",
      queue_empty: "No photos waiting to upload.",
      btn_sync_all: "Upload all",
      btn_upload_one: "Upload",
      btn_remove: "Remove",
      history_title: "History",
      history_sub: "Saved on this device only.",
      history_empty: "No scans saved yet.",
      btn_clear_history: "Clear history",
      btn_view: "View",
      settings_title: "Settings",
      set_lang_label: "Language",
      set_engine_label: "Local engine",
      set_engine_browser: "On-device browser (works offline)",
      set_engine_server: "Local server / kiosk (Wi-Fi)",
      set_thresh_label: "Cloud suggestion threshold",
      set_key_label: "Gemini API key (optional, for Cloud)",
      set_key_note: "Stored only in this browser. Leave blank if the server already has GEMINI_API_KEY configured.",
      btn_close: "Close",
      btn_save: "Save",
      net_online: "Online",
      net_offline: "Offline",
      local_loading: "Local: loading",
      local_ready: "Local: ready",
      local_server: "Local: server ready",
      local_err: "Local: unavailable",
      cloud_ready: "Cloud: ready",
      cloud_nokey: "Cloud: no key",
      cloud_offline: "Cloud: offline",
      sev_healthy: "Healthy",
      sev_moderate: "Moderate",
      sev_high: "High risk",
      sev_critical: "Urgent",
      sev_unknown: "Check",
      confidence: "confidence",
      eng_browser: "On-device offline",
      eng_server: "Local server",
      eng_cloud: "Cloud AI",
      data_zero: "0 KB sent",
      data_sent: "KB sent",
      part_lbl: "Part",
      agree_yes: "Confirmed local check",
      agree_no: "Corrected local check",
      review_head: "Second opinion recommended:",
      btn_check_cloud: "Check with cloud",
      btn_setup_cloud: "Add cloud API key",
      btn_save_queue: "Save to queue",
      btn_read_aloud: "Read aloud",
      btn_ask_cloud: "Ask cloud",
      btn_queue_short: "Queue for cloud",
      tab_organic: "Organic / low-cost",
      tab_symptoms: "Symptoms",
      tab_seen: "Seen in photo",
      tab_chemical: "Chemical",
      tab_prevention: "Prevention",
      ext_tip: "Extension officer:",
      top_possibilities: "Other possibilities",
      no_notes: "No notes available.",
      err_title: "Could not complete check",
      err_try_local: "Try offline check",
      err_settings: "Open settings",
      key_signs: "Signs:",
      first_action: "First step:",
      reason_pepper: "The offline model thinks this is a pepper leaf, not tomato or potato. If it is tomato or potato, check with cloud.",
      reason_lowconf: (pct, thr) => `Confidence (${pct}%) is below ${thr}%. Field backgrounds, fruit, and tubers are handled better by cloud.`,
      reason_entropy: "Several diseases scored similarly. Try a closer photo in shade or ask cloud.",
      toast_saved: "Settings saved.",
      toast_queued: "Saved to sync queue.",
      toast_synced: "Uploaded and updated from cloud.",
      toast_cleared: "History cleared.",
      toast_queue_empty: "Queue is empty.",
      toast_need_cloud: "Connect online and add a cloud API key first.",
      toast_invalid_img: "Please pick an image file.",
      toast_no_speech: "Read aloud is not supported in this browser.",
      toast_speaking: "Reading aloud...",
      toast_online: "Back online.",
      toast_offline: "Offline mode — local check still works.",
    },
    am: {
      subtitle: "የቲማቲምና የድንች በሽታ መለያ",
      settings: "ቅንብር",
      tab_scan: "ምርመራ",
      tab_survey: "የማሳ ቅኝት",
      tab_drone: "ድሮን እና ሴንሰር",
      tab_guide: "የበሽታ መመሪያ",
      drone_title: "የድሮን ቅኝት እና ESP32 ሴንሰር",
      drone_sub: "ለYDJA D73 የመሰሉ ቀላል FPV ድሮኖች፦ ከላይ የተጎዱ ቦታዎችን ይለዩ፣ ከዚያ በእግር ሄደው የቅርብ ቅጠል ፎቶ ያንሱ።",
      drone_h: "1. የድሮን / የላይ ፎቶ ፍተሻ (ExG)",
      drone_note: "ፎቶውን በ4×3 ሳጥኖች ከፋፍሎ የአረንጓዴ መጠንን (ExG = 2g − r − b) ኦፍላይን ያሰላል። የቅርብ ቅጠል ምርመራን አይተካም።",
      dr_pick: "የድሮን ፎቶ ምረጥ",
      dr_empty: "እስካሁን ፎቶ አልተጫነም። በ3–5 ሜትር ከፍታ በመብረር የላይ ፎቶ አስቀምጠው እዚህ ይክፈቱ።",
      dr_flagged: (zones) => `እነዚህን ቦታዎች በእግር ሄደው ይመርምሩ፦ ${zones.join("፣ ")} — በጥላ የቅርብ ቅጠል ፎቶ ያንሱ።`,
      dr_even: "ከሌላው የፎቶ ክፍል ጋር ሲነጻጸር በጣም የተጎዳ ቦታ አልታየም።",
      dr_legend: "ቀይ = ዝቅተኛ አረንጓዴ (ጭንቀት/ቢጫ/ባዶ)፣ ቢጫ = ክትትል፣ አረንጓዴ = ጤናማ።",
      node_h: "2. ESP32 ሴንሰር እና የዋግ ስጋት",
      node_loading: "የESP32 ሁኔታ በመጫን ላይ...",
      node_none: "እስካሁን ከESP32 ዳታ አልመጣም። ሙከራ ለማየት 'የሙከራ ዳታ ላክ' የሚለውን ይጫኑ።",
      node_refresh: "ዳታ አድስ",
      node_sim: "የሙከራ ዳታ ላክ",
      node_hint: "የESP32 ኮድ esp32/automated_farmers_system.ino ላይ ይገኛል (/api/telemetry ላይ ይልካል፣ የውሃ መስኖ ሁኔታንም ይቀይራል)።",
      node_temp: "ሙቀት",
      node_hum: "እርጥበት",
      node_soil: "የአፈር እርጥበት",
      node_solar: "ሶላር / ፓምፕ",
      node_risk: "የዋግ ስጋት (Smith Period)",
      node_irr: "የመስኖ ሁኔታ",
      node_rh_hrs: "RH ≥ 90% ሰዓታት (24ሰ)",
      node_sim_sent: "የሙከራ ዳታ ወደ /api/telemetry ተልኳል።",
      tab_queue: "ወረፋ",
      tab_history: "ታሪክ",
      survey_title: "የማሳ ቅኝት (ብዙ ፎቶ)",
      survey_sub: "በFAO/IPM መመሪያ መሰረት፦ በW-ቅርጽ ይራመዱ፣ የታችኛውንና የላይኛውን ቅጠል ያንሱ፣ ሁሉንም ኦፍላይን ይመርምሩ።",
      survey_setup_h: "1. የማሳ ስፋት እና የናሙና እቅድ",
      sv_size_lbl: "የማሳ ስፋት",
      sv_unit_lbl: "መለኪያ",
      unit_ha: "ሄክታር (ha)",
      unit_timad: "ጥማድ (~0.25 ሄክታር)",
      unit_m2: "ካሬ ሜትር (m²)",
      sv_goal_lbl: "የቅኝት አይነት",
      sv_goal_std: "መደበኛ የFAO ቅኝት (እስከ 50 ፎቶ / ሄክታር)",
      sv_goal_quick: "ፈጣን ፍተሻ (10–20 ፎቶ / ሄክታር)",
      sv_howto_h: "እያንዳንዱን ፎቶ እንዴት ማንሳት አለብዎት",
      sv_how_1: "ከማሳው ዳር 3–5 ሜትር ይተዉ (ጠርዝ አቧራና ነፋስ ስለሚያገኘው)።",
      sv_how_2: "በመንገዱ ላይ በእኩል ርቀት ይራመዱ። እርጥብ፣ ጥላ ያለባቸውና ዝቅተኛ ቦታዎችን ይመልከቱ።",
      sv_how_3: "በእያንዳንዱ ማቆሚያ 1 የታችኛውን ቅጠል (ከአፈር የሚመጡ በሽታዎች) እና 1 የመሃል/ላይ ቅጠል (ዋግ፣ ቫይረስ፣ ምስጥ) ያንሱ።",
      sv_how_4: "ጥቁር ነጠብጣብ ካዩ ወይም ዘግይቶ ዋግ ከጠረጠሩ የቅጠሉን የታችኛውን ገጽ ፎቶ ይጨምሩ።",
      sv_how_5: "ኦፍላይን AI በትክክል እንዲሰራ ቅጠሉን በጥላ፣ ከንጹህ ጀርባ (ደብተር፣ ጨርቅ ወይም መዳፍ) ፊት ያንሱ።",
      sv_ref_h: "ማጣቀሻ ሰንጠረዥ (FAO / ኤክስቴንሽን)",
      tbl_area: "ስፋት",
      tbl_route: "መንገድ",
      tbl_stops: "ማቆሚያ",
      tbl_photos: "ፎቶ",
      tbl_small: "< 0.25 ሄክታር (< 1 ጥማድ)",
      tbl_half: "0.25–0.5 ሄክታር (1–2 ጥማድ)",
      tbl_one: "0.5–1.0 ሄክታር (2–4 ጥማድ)",
      tbl_large: "> 1.0 ሄክታር",
      tbl_blocks: "1 ሄክታር ክፍሎች",
      route_x_short: "X-ቅርጽ",
      route_w_short: "W-ቅርጽ",
      route_x_title: "የX-ቅርጽ መንገድ (ለትንሽ ማሳ — ዳር 3 ሜትር ይተዉ)",
      route_w_title: "የW-ቅርጽ መንገድ (ከዳር 3–5 ሜትር ይተዉ)",
      survey_batch_h: "2. ፎቶዎችን ይጨምሩ እና ቅኝቱን ያካሂዱ",
      sv_btn_cam: "የማቆሚያ ፎቶ አንሳ",
      sv_btn_multi: "ብዙ ፋይሎች ምረጥ",
      sv_btn_run: "ሁሉንም ኦፍላይን መርምር",
      sv_btn_clear: "ዝርዝሩን አጽዳ",
      sv_stop_lbl: "ማቆሚያ",
      sv_lower: "የታች ቅጠል",
      sv_upper: "የላይ ቅጠል",
      sv_photos_word: "ፎቶዎች",
      sv_plan_blocks: (b) => `በ${b} የ1 ሄክታር ክፍሎች ይከፋፈል።`,
      sv_plan_main: (stops, perStop, total) => `${stops} ማቆሚያዎች × ${perStop} ቅጠል = ${total} ፎቶዎች`,
      sv_plan_sub: (areaHa, route) => `የማሳ ስፋት፦ ${areaHa} ሄክታር · መንገድ፦ ${route}`,
      sv_need_more: (n) => `${n} ተጨማሪ ይመከራል`,
      sv_target_met: "ዒላማው ተሞልቷል",
      sv_analyzing: (i, n) => `ፎቶ ${i} ከ ${n} ኦፍላይን እየተመረመረ ነው (0 KB)...`,
      sv_done_status: (n, ms) => `${n} ፎቶዎች በ${(ms / 1000).toFixed(1)} ሰከንድ ውስጥ ኦፍላይን ተመርምረዋል (0 KB)።`,
      sv_incidence: "የበሽታ ስርጭት",
      sv_healthy_pct: "ጤናማ",
      sv_unsure: "ክላውድ የሚያስፈልግ",
      sv_lb_alert: "አስቸኳይ፦ ዘግይቶ የሚከሰት ዋግ (Late Blight) ተገኝቷል። በFAO/IPM መመሪያ አንድ የተረጋገጠ ፎቶ እንኳ ቢገኝ በሙሉ ማሳው ወዲያውኑ እርምጃ መውሰድና ለጎረቤት አርሶ አደሮች ማሳወቅ ያስፈልጋል።",
      sv_high_alert: "ከፍተኛ የበሽታ ስርጭት (ከ20% በላይ ቅጠሎች)። በሙሉ ማሳው ሕክምና ያቅዱ።",
      sv_mod_alert: "መካከለኛ የበሽታ ስርጭት። የተጠቁ የታችኛውን ቅጠሎች ያስወግዱና ጤናማ መስመሮችን ይከላከሉ።",
      sv_low_alert: "ዝቅተኛ ስርጭት። የተጎዱ ቅጠሎችን ያስወግዱ እና በ3–5 ቀናት ውስጥ እንደገና ይፈትሹ።",
      sv_all_ok: "በተመረመሩት ቅጠሎች ላይ በሽታ አልተገኘም። ከዝናብ ወይም ጉም በኋላ መፈተሽዎን ይቀጥሉ።",
      sv_breakdown_h: "ዝርዝር ውጤት",
      sv_col_cond: "ሁኔታ",
      sv_col_count: "ብዛት",
      sv_col_pct: "%",
      sv_queue_unsure: (n) => `${n} እርግጠኛ ያልሆኑ ፎቶዎችን ወደ ክላውድ ወረፋ አስገባ`,
      sv_save_report: "ሪፖርቱን ታሪክ ውስጥ አስቀምጥ",
      sv_report_saved: "የቅኝት ሪፖርቱ ታሪክ ውስጥ ተቀምጧል።",
      sv_queued_n: (n) => `${n} እርግጠኛ ያልሆኑ ፎቶዎች ወረፋ ውስጥ ተጨምረዋል።`,
      mode_heading: "አሰራር",
      mode_auto_title: "ራስ-ሰር (መጀመሪያ ኦፍላይን)",
      mode_auto_desc: "በመሣሪያው ላይ በ0 KB ይመረምራል፤ እርግጠኛ ካልሆነ ወደ ክላውድ ይመክራል።",
      mode_local_title: "ኦፍላይን / በመሣሪያው ብቻ",
      mode_local_desc: "ያለ ኢንተርኔት በስልክዎ ወይም ኮምፒውተርዎ ላይ ይሰራል።",
      mode_cloud_title: "ክላውድ (Cloud)",
      mode_cloud_desc: "የተጨመቀ ፎቶ ይልካል። ለማሳ፣ ለፍሬ እና ለድንች እጅግ የተሻለ ነው።",
      photo_heading: "ፎቶ",
      drop_title: "የቅጠል፣ የፍሬ ወይም የድንች ፎቶ ይምረጡ",
      drop_sub: "ለኦፍላይን ሁኔታ በጥላ የተነሳ አንድ ግልጽ ቅጠል ይመረጣል",
      btn_camera: "ፎቶ አንሳ",
      btn_upload: "ፋይል ምረጥ",
      btn_analyze: "ሰብሉን መርምር",
      btn_analyze_local: "ኦፍላይን መርምር",
      btn_analyze_cloud: "ወደ ክላውድ ላክ",
      photo_tip: "ምክር፦ ሳያንቀሳቅሱ፣ ከከባድ ፀሐይ ራቅ አድርገው አንድ ቅጠል ወይም የተጎዳውን ቦታ በቅርብ ያንሱ።",
      offline_prompt: "ያለ ኔትወርክ ለመጠቀም ኦፍላይን ሞዴሉን (6.1 MB) ያውርዱ።",
      offline_downloading: "በማውረድ ላይ...",
      offline_saved: "ኦፍላይን ሞዴሉ በመሣሪያው ላይ ተቀምጧል።",
      offline_saved_btn: "ተቀምጧል",
      offline_loaded_mem: "ሞዴሉ ተጭኗል። ኦፍላይን እንዲቀመጥ አንዴ ገጹን ያድሱ።",
      btn_cache_offline: "ለኦፍላይን አውርድ",
      result_heading: "ውጤት",
      empty_intro: "የተለመዱ የቲማቲም እና የድንች በሽታዎችን ለመለየት ፎቶ ያንሱ ወይም ይምረጡ።",
      covers_tomato: "<strong>ቲማቲም፦</strong> ዘግይቶ የሚከሰት ዋግ፣ ቀደምት ዋግ፣ ባክቴሪያል ነጠብጣብ፣ ሴፕቶሪያ፣ ቅጠል ሻጋታ፣ ዒላማ ነጠብጣብ፣ የሸረሪት ምስጥ፣ ቢጫ መጠቀለል ቫይረስ፣ ሞዛይክ ቫይረስ፣ ጤናማ።",
      covers_potato: "<strong>ድንች፦</strong> ዘግይቶ የሚከሰት ዋግ፣ ቀደምት ዋግ፣ ጤናማ።",
      loading_local: "ፎቶው በመሣሪያው ላይ እየተመረመረ ነው...",
      loading_local_sub: "0 KB ዳታ።",
      loading_cloud: "የተጨመቀ ፎቶ ወደ ክላውድ እየተላከ ነው...",
      loading_cloud_sub: "ዳታ ለመቆጠብ ፎቶው ቀንሷል።",
      disclaimer: "ማሳሰቢያ፦ ይህ መተግበሪያ ለቅድመ-ማጣሪያ ብቻ ነው። ከባድ በሽታ (በተለይ ዘግይቶ የሚከሰት ዋግ) ሲያጋጥም ወይም ጠንካራ ኬሚካል ከመጠቀምዎ በፊት የግብርና ኤክስቴንሽን ባለሙያ ያማክሩ።",
      guide_title: "የበሽታ መመሪያ",
      guide_sub: "ያለ ኢንተርኔት ይሰራል። ምልክቶችን እና ዝቅተኛ ወጪ ሕክምናዎችን ያወዳድሩ።",
      filter_all: "ሁሉም",
      filter_tomato: "ቲማቲም",
      filter_potato: "ድንች",
      filter_urgent: "አስቸኳይ",
      filter_healthy: "ጤናማ",
      queue_title: "የመላኪያ ወረፋ",
      queue_sub: "ኦፍላይን እያሉ የተቀመጡ ፎቶዎች። ኔትወርክ ሲኖር ወደ ክላውድ ይላኩ።",
      queue_empty: "ለመላክ የተቀመጠ ፎቶ የለም።",
      btn_sync_all: "ሁሉንም ላክ",
      btn_upload_one: "ላክ",
      btn_remove: "አጥፋ",
      history_title: "የምርመራ ታሪክ",
      history_sub: "በዚህ መሣሪያ ላይ ብቻ ይቀመጣል።",
      history_empty: "እስካሁን የተቀመጠ ምርመራ የለም።",
      btn_clear_history: "ታሪክ አጽዳ",
      btn_view: "ክፈት",
      settings_title: "ቅንብር",
      set_lang_label: "ቋንቋ",
      set_engine_label: "የኦፍላይን ሞዴል",
      set_engine_browser: "በመሣሪያው ብራውዘር (ኦፍላይን ይሰራል)",
      set_engine_server: "በአካባቢ ሰርቨር / ዋይፋይ",
      set_thresh_label: "ወደ ክላውድ የመምከር ወሰን",
      set_key_label: "Gemini API ቁልፍ (ለክላውድ ብቻ)",
      set_key_note: "በዚህ ብራውዘር ውስጥ ብቻ ይቀመጣል። ሰርቨሩ GEMINI_API_KEY ካለው ባዶ ይተዉት።",
      btn_close: "ዝጋ",
      btn_save: "አስቀምጥ",
      net_online: "ኦንላይን",
      net_offline: "ኦፍላይን",
      local_loading: "ኦፍላይን፦ በመጫን ላይ",
      local_ready: "ኦፍላይን፦ ዝግጁ",
      local_server: "ኦፍላይን፦ ሰርቨር ዝግጁ",
      local_err: "ኦፍላይን፦ የለም",
      cloud_ready: "ክላውድ፦ ዝግጁ",
      cloud_nokey: "ክላውድ፦ ቁልፍ የለም",
      cloud_offline: "ክላውድ፦ ኔትወርክ የለም",
      sev_healthy: "ጤናማ",
      sev_moderate: "መካከለኛ",
      sev_high: "ከፍተኛ ስጋት",
      sev_critical: "አስቸኳይ",
      sev_unknown: "ይረጋገጥ",
      confidence: "እርግጠኝነት",
      eng_browser: "ኦፍላይን (በመሣሪያ)",
      eng_server: "የአካባቢ ሰርቨር",
      eng_cloud: "ክላውድ AI",
      data_zero: "0 KB ተልኳል",
      data_sent: "KB ተልኳል",
      part_lbl: "ክፍል",
      agree_yes: "የኦፍላይን ውጤት ተረጋግጧል",
      agree_no: "የኦፍላይን ውጤት ተስተካክሏል",
      review_head: "ተጨማሪ ማረጋገጫ ይመከራል፦",
      btn_check_cloud: "በክላውድ አረጋግጥ",
      btn_setup_cloud: "የክላውድ ቁልፍ አስገባ",
      btn_save_queue: "ወረፋ ውስጥ አስቀምጥ",
      btn_read_aloud: "በድምጽ አንብብ",
      btn_ask_cloud: "ክላውድ ጠይቅ",
      btn_queue_short: "ለክላውድ አስቀምጥ",
      tab_organic: "ተፈጥሯዊ / ርካሽ",
      tab_symptoms: "ምልክቶች",
      tab_seen: "በፎቶው ላይ የታየ",
      tab_chemical: "ኬሚካል",
      tab_prevention: "መከላከል",
      ext_tip: "የግብርና ባለሙያ፦",
      top_possibilities: "ሌሎች ግምቶች",
      no_notes: "ተጨማሪ ማስታወሻ የለም።",
      err_title: "ምርመራው አልተሳካም",
      err_try_local: "ኦፍላይን ሞክር",
      err_settings: "ቅንብር ክፈት",
      key_signs: "ምልክት፦",
      first_action: "መጀመሪያ እርምጃ፦",
      reason_pepper: "ኦፍላይን ሞዴሉ ይህን ቅጠል ቃሪያ ብሎታል። የቲማቲም ወይም የድንች ከሆነ በክላውድ ያረጋግጡ።",
      reason_lowconf: (pct, thr) => `እርግጠኝነቱ (${pct}%) ከ${thr}% በታች ነው። ለማሳ ፎቶ፣ ፍሬ ወይም ድንች ክላውድ የተሻለ ነው።`,
      reason_entropy: "ብዙ በሽታዎች ተቀራራቢ ውጤት አምጥተዋል። በጥላ ቅርብ ፎቶ ይድገሙ ወይም ክላውድ ይጠይቁ።",
      toast_saved: "ቅንብሩ ተቀምጧል።",
      toast_queued: "ወረፋ ውስጥ ተቀምጧል።",
      toast_synced: "ወደ ክላውድ ተልኮ ተዘምኗል።",
      toast_cleared: "ታሪክ ጸድቷል።",
      toast_queue_empty: "ወረፋው ባዶ ነው።",
      toast_need_cloud: "መጀመሪያ ኦንላይን ይሁኑና የክላውድ API ቁልፍ ያስገቡ።",
      toast_invalid_img: "እባክዎ ትክክለኛ የምስል ፋይል ይምረጡ።",
      toast_no_speech: "ይህ ብራውዘር በድምጽ ማንበብን አይደግፍም።",
      toast_speaking: "በድምጽ በማንበብ ላይ...",
      toast_online: "ኔትወርክ ተመልሷል።",
      toast_offline: "ኦፍላይን ሁኔታ — በመሣሪያው መመርመር ይችላሉ።",
    },
  };

  const state = {
    lang: localStorage.getItem("cg_lang") || "en",
    mode: "auto",
    localEngine: localStorage.getItem("cg_local_engine") || "browser",
    threshold: Number(localStorage.getItem("cg_threshold") || 75) / 100,
    apiKey: localStorage.getItem("cg_gemini_key") || "",
    selectedFile: null,
    previewUrl: null,
    diseasesEn: {},
    diseasesAm: {},
    classes: [],
    meta: null,
    ortSession: null,
    ortLoadingPromise: null,
    serverHealth: null,
    lastResult: null,
    activeGuideTab: "organic",
    activeDiseaseFilter: "all",
    localStatus: "loading", // loading | ready | server | err
    surveyItems: [], // { file, thumbUrl, result }
    surveySummary: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function t(key) {
    const dict = I18N[state.lang] || I18N.en;
    return dict[key] !== undefined ? dict[key] : I18N.en[key] ?? key;
  }

  function currentDiseases() {
    return state.lang === "am" && Object.keys(state.diseasesAm).length
      ? state.diseasesAm
      : state.diseasesEn;
  }

  function diseaseById(id) {
    return currentDiseases()[id] || state.diseasesEn[id] || {};
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
  }

  // Apply i18n text to static DOM
  function applyTranslations() {
    document.documentElement.lang = state.lang;
    $$("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      const val = t(key);
      if (typeof val === "string") {
        if (val.includes("<strong>")) el.innerHTML = val;
        else el.textContent = val;
      }
    });
    $$(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });
    updateAnalyzeButtonLabel();
    updateStatusLine();
    renderDiseaseGuide();
    renderSurveyPlan();
    renderSurveyGrid();
    if (state.surveySummary) renderSurveyReport(state.surveySummary);
    if (state.lastResult && !$("#result-content").hidden) {
      renderResult(state.lastResult);
    }
    renderQueue();
    renderHistory();
  }

  function setLanguage(lang) {
    state.lang = lang === "am" ? "am" : "en";
    localStorage.setItem("cg_lang", state.lang);
    applyTranslations();
  }

  function updateAnalyzeButtonLabel() {
    const btn = $("#btn-analyze");
    if (!btn) return;
    btn.textContent =
      state.mode === "cloud"
        ? t("btn_analyze_cloud")
        : state.mode === "local"
        ? t("btn_analyze_local")
        : t("btn_analyze");
  }

  // IndexedDB
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("queue")) {
          db.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
        }
        if (!db.objectStoreNames.contains("history")) {
          db.createObjectStore("history", { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbAdd(store, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      const req = tx.objectStore(store).add(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGetAll(store) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result || []).reverse());
      req.onerror = () => reject(req.error);
    });
  }

  async function dbDelete(store, id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbClear(store) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Image helpers
  async function compressImage(fileOrBlob, maxSide = 1024, quality = 0.82) {
    const bitmap = await createImageBitmap(fileOrBlob);
    let { width, height } = bitmap;
    if (Math.max(width, height) > maxSide) {
      const scale = maxSide / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, width, height);
    if (bitmap.close) bitmap.close();
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality));
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // Status line
  function hasCloudCapability() {
    if (!navigator.onLine) return false;
    return Boolean((state.serverHealth && state.serverHealth.cloud_configured) || state.apiKey.trim());
  }

  function updateStatusLine() {
    const net = $("#st-net");
    if (navigator.onLine) {
      net.className = "ok";
      net.textContent = t("net_online");
    } else {
      net.className = "off";
      net.textContent = t("net_offline");
    }

    const loc = $("#st-local");
    if (state.localStatus === "ready") {
      loc.className = "ok";
      loc.textContent = t("local_ready");
    } else if (state.localStatus === "server") {
      loc.className = "ok";
      loc.textContent = t("local_server");
    } else if (state.localStatus === "err") {
      loc.className = "off";
      loc.textContent = t("local_err");
    } else {
      loc.className = "warn";
      loc.textContent = t("local_loading");
    }

    const cld = $("#st-cloud");
    if (!navigator.onLine) {
      cld.className = "off";
      cld.textContent = t("cloud_offline");
    } else if (hasCloudCapability()) {
      cld.className = "ok";
      cld.textContent = t("cloud_ready");
    } else {
      cld.className = "warn";
      cld.textContent = t("cloud_nokey");
    }
  }

  // Load metadata & both EN/AM disease guides
  async function loadMetadata() {
    const [enResp, amResp, classesResp, metaResp] = await Promise.all([
      fetch("/data/diseases.json"),
      fetch("/data/diseases_am.json").catch(() => null),
      fetch(`${MODEL_BASE}/class_names.json`),
      fetch(`${MODEL_BASE}/model_meta.json`),
    ]);
    state.diseasesEn = await enResp.json();
    if (amResp && amResp.ok) {
      state.diseasesAm = await amResp.json();
    }
    state.classes = await classesResp.json();
    state.meta = await metaResp.json();
  }

  async function checkServerHealth() {
    try {
      const resp = await fetch("/api/health", { cache: "no-store" });
      if (resp.ok) state.serverHealth = await resp.json();
    } catch {
      state.serverHealth = null;
    }
    updateStatusLine();
  }

  // Load ONNX Runtime Web
  async function ensureBrowserOrt() {
    if (state.ortSession) return state.ortSession;
    if (state.ortLoadingPromise) return state.ortLoadingPromise;
    if (typeof window.ort === "undefined") {
      throw new Error("Local ONNX Runtime Web library failed to load.");
    }

    state.localStatus = "loading";
    updateStatusLine();
    state.ortLoadingPromise = (async () => {
      try {
        window.ort.env.wasm.wasmPaths = "/vendor/ort/";
        window.ort.env.wasm.numThreads = 1;
        const modelFile = (state.meta && state.meta.file) || "model_single.onnx";
        const modelResp = await fetch(`${MODEL_BASE}/${modelFile}`);
        if (!modelResp.ok) throw new Error(`HTTP ${modelResp.status} loading ${modelFile}`);
        const buffer = await modelResp.arrayBuffer();
        const session = await window.ort.InferenceSession.create(buffer, {
          executionProviders: ["wasm"],
          graphOptimizationLevel: "all",
        });
        state.ortSession = session;
        state.localStatus = "ready";
        updateStatusLine();
        return session;
      } catch (err) {
        state.ortLoadingPromise = null;
        state.localStatus =
          state.serverHealth && state.serverHealth.local_server_onnx_ready ? "server" : "err";
        updateStatusLine();
        throw err;
      }
    })();
    return state.ortLoadingPromise;
  }

  // Exact PyTorch preprocessing: Resize(256) -> CenterCrop(224) -> RGB/255 -> ImageNet norm -> CHW
  async function preprocessToTensor(fileOrBlob) {
    const bitmap = await createImageBitmap(fileOrBlob);
    const shortSide = Math.min(bitmap.width, bitmap.height);
    const scale = 256 / shortSide;
    const newW = Math.max(224, Math.round(bitmap.width * scale));
    const newH = Math.max(224, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, -(newW - 224) / 2, -(newH - 224) / 2, newW, newH);
    if (bitmap.close) bitmap.close();

    const { data } = ctx.getImageData(0, 0, 224, 224);
    const hw = 224 * 224;
    const out = new Float32Array(3 * hw);
    for (let i = 0; i < hw; i++) {
      out[i] = (data[i * 4] / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      out[hw + i] = (data[i * 4 + 1] / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      out[2 * hw + i] = (data[i * 4 + 2] / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    }
    return new window.ort.Tensor("float32", out, [1, 3, 224, 224]);
  }

  function softmax(logits) {
    let maxVal = -Infinity;
    for (let i = 0; i < logits.length; i++) if (logits[i] > maxVal) maxVal = logits[i];
    const exps = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      const e = Math.exp(logits[i] - maxVal);
      exps[i] = e;
      sum += e;
    }
    return Array.from(exps, (e) => e / sum);
  }

  async function runLocalBrowserInference(fileOrBlob) {
    const t0 = performance.now();
    const session = await ensureBrowserOrt();
    const tensor = await preprocessToTensor(fileOrBlob);
    const inputName = (state.meta && state.meta.input_name) || session.inputNames[0];
    const outputName = (state.meta && state.meta.output_name) || session.outputNames[0];
    const results = await session.run({ [inputName]: tensor });
    const probs = softmax(results[outputName].data);
    const elapsedMs = performance.now() - t0;

    const indexed = probs.map((p, idx) => ({ idx, p })).sort((a, b) => b.p - a.p);
    const top5 = indexed.slice(0, 5).map(({ idx, p }) => {
      const id = state.classes[idx];
      const info = diseaseById(id);
      return {
        class_id: id,
        crop: info.crop || "Unknown",
        name: info.name || id.replaceAll("_", " "),
        confidence: Number(p.toFixed(4)),
        severity: info.severity || "moderate",
        is_healthy: Boolean(info.is_healthy),
      };
    });

    const best = top5[0];
    const entropy = -probs.reduce((acc, p) => acc + (p > 1e-12 ? p * Math.log(p) : 0), 0);
    const isPepper = best.class_id.startsWith("Pepper");
    const lowConf = best.confidence < state.threshold;
    const needsCloud = lowConf || isPepper || entropy > 1.0;

    return {
      engine: "on-device-browser-onnx",
      latency_ms: Math.round(elapsedMs),
      upload_kb: 0,
      top_prediction: best,
      alternatives: top5.slice(1),
      confidence_threshold: state.threshold,
      uncertainty_entropy: Number(entropy.toFixed(3)),
      needs_cloud_review: needsCloud,
      review_reason_code: isPepper ? "pepper" : lowConf ? "lowconf" : entropy > 1.0 ? "entropy" : null,
      disease_info: diseaseById(best.class_id),
    };
  }

  async function runLocalServerInference(fileOrBlob) {
    const form = new FormData();
    const compact = await compressImage(fileOrBlob, 800, 0.85);
    form.append("file", compact, "leaf.jpg");
    const resp = await fetch("/api/predict/local", { method: "POST", body: form });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || `Server error (${resp.status})`);
    }
    const data = await resp.json();
    data.upload_kb = 0;
    const cid = data.top_prediction?.class_id || "";
    data.review_reason_code = cid.startsWith("Pepper")
      ? "pepper"
      : (data.top_prediction?.confidence ?? 1) < state.threshold
      ? "lowconf"
      : (data.uncertainty_entropy ?? 0) > 1.0
      ? "entropy"
      : null;
    return data;
  }

  async function runLocal(fileOrBlob) {
    if (state.localEngine === "server" && state.serverHealth && state.serverHealth.local_server_onnx_ready) {
      return runLocalServerInference(fileOrBlob);
    }
    try {
      return await runLocalBrowserInference(fileOrBlob);
    } catch (browserErr) {
      if (state.serverHealth && state.serverHealth.local_server_onnx_ready) {
        return await runLocalServerInference(fileOrBlob);
      }
      throw browserErr;
    }
  }

  async function runCloud(fileOrBlob, localHint = null) {
    const compact = await compressImage(fileOrBlob, 1024, 0.82);
    const form = new FormData();
    form.append("file", compact, "crop.jpg");
    form.append("language", state.lang === "am" ? "Amharic" : "English");
    if (localHint) form.append("local_hint", localHint);

    const headers = {};
    if (state.apiKey.trim()) headers["X-Gemini-Api-Key"] = state.apiKey.trim();

    const resp = await fetch("/api/predict/cloud", { method: "POST", headers, body: form });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || `Cloud error (${resp.status})`);
    }
    const data = await resp.json();
    if (!data.upload_kb) data.upload_kb = Math.round(compact.size / 1024);
    return data;
  }

  async function analyzeCurrentPhoto(forceEngine = null) {
    if (!state.selectedFile) return;
    const mode = forceEngine || state.mode;
    const btn = $("#btn-analyze");
    btn.disabled = true;
    $("#result-empty").hidden = true;
    $("#result-content").hidden = true;
    $("#result-loading").hidden = false;

    try {
      let result = null;
      if (mode === "cloud") {
        $("#loading-title").textContent = t("loading_cloud");
        $("#loading-sub").textContent = t("loading_cloud_sub");
        const hint = state.lastResult?.top_prediction
          ? `${state.lastResult.top_prediction.name} (${Math.round(state.lastResult.top_prediction.confidence * 100)}%)`
          : null;
        result = await runCloud(state.selectedFile, hint);
      } else {
        $("#loading-title").textContent = t("loading_local");
        $("#loading-sub").textContent = t("loading_local_sub");
        result = await runLocal(state.selectedFile);
      }

      state.lastResult = result;
      renderResult(result);

      const thumbBlob = await compressImage(state.selectedFile, 220, 0.72);
      const thumbUrl = await blobToDataUrl(thumbBlob);
      await dbAdd("history", {
        timestamp: Date.now(),
        thumbUrl,
        engine: result.engine,
        class_id: result.top_prediction.class_id,
        crop: result.top_prediction.crop,
        name: result.top_prediction.name,
        confidence: result.top_prediction.confidence,
        severity: result.top_prediction.severity,
        result,
      });
      await renderHistory();
    } catch (err) {
      $("#result-loading").hidden = true;
      $("#result-content").hidden = false;
      $("#result-content").innerHTML = `
        <div class="result-head high">
          <div class="result-crop">${escapeHtml(t("err_title"))}</div>
          <p class="summary-p" style="margin:6px 0 0;">${escapeHtml(err.message || String(err))}</p>
        </div>
        <div class="inline-actions">
          <button type="button" class="btn btn-primary" id="err-try-local">${escapeHtml(t("err_try_local"))}</button>
          <button type="button" class="btn" id="err-queue-photo">${escapeHtml(t("btn_save_queue"))}</button>
          <button type="button" class="btn" id="err-open-settings">${escapeHtml(t("err_settings"))}</button>
        </div>
      `;
      $("#err-try-local").onclick = () => analyzeCurrentPhoto("local");
      $("#err-queue-photo").onclick = () => queueCurrentPhoto(state.lastResult);
      $("#err-open-settings").onclick = openSettings;
    } finally {
      $("#result-loading").hidden = true;
      btn.disabled = false;
    }
  }

  function formatEngineLabel(engine) {
    if (engine === "on-device-browser-onnx") return t("eng_browser");
    if (engine === "local-server-onnx") return t("eng_server");
    if ((engine || "").includes("cloud")) return t("eng_cloud");
    return engine || "";
  }

  function severityLabel(sev) {
    return t("sev_" + (sev || "unknown"));
  }

  function reviewReasonText(res) {
    const pct = Math.round((res.top_prediction?.confidence || 0) * 100);
    const thr = Math.round((res.confidence_threshold || state.threshold) * 100);
    if (res.review_reason_code === "pepper") return t("reason_pepper");
    if (res.review_reason_code === "lowconf") return t("reason_lowconf")(pct, thr);
    if (res.review_reason_code === "entropy") return t("reason_entropy");
    return res.review_reason || t("reason_lowconf")(pct, thr);
  }

  function renderResult(res) {
    const pred = res.top_prediction || {};
    const isCloud = (res.engine || "").includes("cloud");
    // For local model predictions, dynamically pick EN or AM disease info so language switching works immediately!
    const localInfo = !isCloud && pred.class_id ? diseaseById(pred.class_id) : null;
    const info = localInfo && Object.keys(localInfo).length ? localInfo : res.disease_info || {};
    const displayName = !isCloud && info.name ? info.name : pred.name || info.name;
    const displayCrop = !isCloud && info.crop ? info.crop : pred.crop || info.crop || "";
    const sev = pred.severity || info.severity || "unknown";
    const pct = Math.round((pred.confidence || 0) * 100);

    const metaParts = [
      formatEngineLabel(res.engine),
      `${res.latency_ms} ms`,
      isCloud ? `${res.upload_kb || "?"} ${t("data_sent")}` : t("data_zero"),
    ];
    if (pred.part_shown && pred.part_shown !== "unknown") {
      metaParts.push(`${t("part_lbl")}: ${pred.part_shown}`);
    }
    if (res.agrees_with_local === true) metaParts.push(t("agree_yes"));
    if (res.agrees_with_local === false) metaParts.push(t("agree_no"));

    const reviewBlock = res.needs_cloud_review
      ? `
        <div class="alert-box">
          <strong>${escapeHtml(t("review_head"))}</strong> ${escapeHtml(reviewReasonText(res))}
          <div class="inline-actions">
            ${
              navigator.onLine
                ? `<button type="button" class="btn btn-cloud" id="btn-escalate-cloud">${escapeHtml(
                    hasCloudCapability() ? t("btn_check_cloud") : t("btn_setup_cloud")
                  )}</button>`
                : ""
            }
            <button type="button" class="btn" id="btn-save-queue">${escapeHtml(t("btn_save_queue"))}</button>
          </div>
        </div>
      `
      : "";

    const altRows =
      Array.isArray(res.alternatives) && res.alternatives.length
        ? `
        <div class="alt-box">
          <h3>${escapeHtml(t("top_possibilities"))}</h3>
          ${[pred, ...res.alternatives]
            .slice(0, 4)
            .map((p) => {
              const altInfo = !isCloud && p.class_id ? diseaseById(p.class_id) : {};
              const label = altInfo.name || p.name;
              const w = Math.max(2, Math.round((p.confidence || 0) * 100));
              return `
                <div class="bar-row">
                  <span>${escapeHtml(label)}</span>
                  <div class="bar-bg"><div class="bar-fg" style="width:${w}%"></div></div>
                  <span class="bar-val">${Math.round((p.confidence || 0) * 100)}%</span>
                </div>
              `;
            })
            .join("")}
        </div>
      `
        : "";

    const evidenceItems =
      Array.isArray(res.visual_evidence) && res.visual_evidence.length
        ? res.visual_evidence
        : info.symptoms || [];

    const tabs = [
      { id: "organic", label: t("tab_organic"), items: info.organic_treatment || [] },
      { id: "symptoms", label: isCloud ? t("tab_seen") : t("tab_symptoms"), items: evidenceItems },
      { id: "chemical", label: t("tab_chemical"), items: info.chemical_treatment || [] },
      { id: "prevention", label: t("tab_prevention"), items: info.prevention || [] },
    ];
    const activeTabObj = tabs.find((x) => x.id === state.activeGuideTab) || tabs[0];

    $("#result-content").innerHTML = `
      <div class="result-head ${escapeHtml(sev)}">
        <div class="result-head-top">
          <div>
            <div class="result-crop">${escapeHtml(displayCrop)} · ${escapeHtml(severityLabel(sev))}</div>
            <h3 class="result-title">${escapeHtml(displayName)}</h3>
            <div class="result-sci">${escapeHtml(info.scientific_name || "")}</div>
          </div>
          <div class="result-conf">
            <strong>${pct}%</strong>
            <span>${escapeHtml(t("confidence"))}</span>
          </div>
        </div>
        ${info.urgency ? `<div class="result-urgency">${escapeHtml(info.urgency)}</div>` : ""}
      </div>

      <p class="meta-line">${escapeHtml(metaParts.join(" · "))}</p>

      ${reviewBlock}

      <p class="summary-p">${escapeHtml(info.summary || "")}</p>

      <div class="inline-actions" style="margin-bottom:12px;">
        <button type="button" class="btn" id="btn-read-aloud">${escapeHtml(t("btn_read_aloud"))}</button>
        ${!isCloud && navigator.onLine ? `<button type="button" class="btn" id="btn-second-opinion">${escapeHtml(t("btn_ask_cloud"))}</button>` : ""}
        ${!isCloud ? `<button type="button" class="btn" id="btn-queue-anyway">${escapeHtml(t("btn_queue_short"))}</button>` : ""}
      </div>

      <div class="subtabs">
        ${tabs
          .map(
            (x) => `<button type="button" class="subtab ${x.id === activeTabObj.id ? "active" : ""}" data-gtab="${x.id}">${escapeHtml(x.label)}</button>`
          )
          .join("")}
      </div>

      <ul class="guide-list">
        ${
          activeTabObj.items.length
            ? activeTabObj.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")
            : `<li>${escapeHtml(t("no_notes"))}</li>`
        }
      </ul>
      ${
        info.when_to_escalate
          ? `<p class="ext-note"><strong>${escapeHtml(t("ext_tip"))}</strong> ${escapeHtml(info.when_to_escalate)}</p>`
          : ""
      }

      ${altRows}
    `;

    $("#result-content").hidden = false;

    $$("#result-content [data-gtab]").forEach((btn) => {
      btn.onclick = () => {
        state.activeGuideTab = btn.dataset.gtab;
        renderResult(res);
      };
    });

    $("#btn-read-aloud").onclick = () => speakDiagnosis(displayName, pct, info);
    const escBtn = $("#btn-escalate-cloud");
    if (escBtn) {
      escBtn.onclick = () => (hasCloudCapability() ? analyzeCurrentPhoto("cloud") : openSettings());
    }
    const secondBtn = $("#btn-second-opinion");
    if (secondBtn) {
      secondBtn.onclick = () => (hasCloudCapability() ? analyzeCurrentPhoto("cloud") : openSettings());
    }
    const saveQ = $("#btn-save-queue");
    if (saveQ) saveQ.onclick = () => queueCurrentPhoto(res);
    const queueAnyway = $("#btn-queue-anyway");
    if (queueAnyway) queueAnyway.onclick = () => queueCurrentPhoto(res);
  }

  function speakDiagnosis(name, pct, info) {
    if (!("speechSynthesis" in window)) {
      showToast(t("toast_no_speech"));
      return;
    }
    window.speechSynthesis.cancel();
    const steps = (info.organic_treatment || []).slice(0, 3).join(". ");
    const text = `${name}. ${pct}%. ${info.urgency || ""}. ${info.summary || ""}. ${steps}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = state.lang === "am" ? "am-ET" : "en-US";
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
    showToast(t("toast_speaking"));
  }

  // Queue & History
  async function queueCurrentPhoto(localRes = null) {
    if (!state.selectedFile) return;
    const compact = await compressImage(state.selectedFile, 1024, 0.82);
    const dataUrl = await blobToDataUrl(compact);
    await dbAdd("queue", {
      timestamp: Date.now(),
      dataUrl,
      sizeKb: Math.round(compact.size / 1024),
      class_id: localRes?.top_prediction?.class_id || null,
      localName: localRes?.top_prediction?.name || "Pending",
      localConf: localRes?.top_prediction?.confidence ?? null,
    });
    await renderQueue();
    showToast(t("toast_queued"));
  }

  async function renderQueue() {
    const items = await dbGetAll("queue");
    const badge = $("#queue-badge");
    badge.textContent = String(items.length);
    badge.hidden = items.length === 0;

    const list = $("#queue-list");
    if (!items.length) {
      list.innerHTML = `<div class="panel" style="color:var(--muted);">${escapeHtml(t("queue_empty"))}</div>`;
      return;
    }

    list.innerHTML = items
      .map((item) => {
        const localized = item.class_id ? diseaseById(item.class_id).name : null;
        const name = localized || item.localName;
        return `
          <div class="record-row">
            <img class="thumb" src="${item.dataUrl}" alt="" />
            <div>
              <strong>${escapeHtml(name)} ${item.localConf !== null ? `(${Math.round(item.localConf * 100)}%)` : ""}</strong>
              <span>${new Date(item.timestamp).toLocaleString()} · ${item.sizeKb || "?"} KB</span>
            </div>
            <div class="record-btns">
              <button class="btn btn-cloud" type="button" data-sync-id="${item.id}">${escapeHtml(t("btn_upload_one"))}</button>
              <button class="btn" type="button" data-del-queue="${item.id}">${escapeHtml(t("btn_remove"))}</button>
            </div>
          </div>
        `;
      })
      .join("");

    $$("[data-sync-id]").forEach((btn) => {
      btn.onclick = () => syncQueueItem(Number(btn.dataset.syncId));
    });
    $$("[data-del-queue]").forEach((btn) => {
      btn.onclick = async () => {
        await dbDelete("queue", Number(btn.dataset.delQueue));
        await renderQueue();
      };
    });
  }

  async function syncQueueItem(id) {
    if (!hasCloudCapability()) {
      openSettings();
      showToast(t("toast_need_cloud"));
      return;
    }
    const items = await dbGetAll("queue");
    const item = items.find((x) => x.id === id);
    if (!item) return;

    try {
      const blob = await (await fetch(item.dataUrl)).blob();
      const hint = item.localConf !== null ? `${item.localName} (${Math.round(item.localConf * 100)}%)` : null;
      const result = await runCloud(blob, hint);
      await dbDelete("queue", id);
      await dbAdd("history", {
        timestamp: Date.now(),
        thumbUrl: item.dataUrl,
        engine: result.engine,
        class_id: result.top_prediction.class_id,
        crop: result.top_prediction.crop,
        name: result.top_prediction.name,
        confidence: result.top_prediction.confidence,
        severity: result.top_prediction.severity,
        result,
      });
      state.lastResult = result;
      renderResult(result);
      await renderQueue();
      await renderHistory();
      switchView("scan");
      showToast(t("toast_synced"));
    } catch (err) {
      showToast(err.message);
    }
  }

  async function syncAllQueued() {
    const items = await dbGetAll("queue");
    if (!items.length) {
      showToast(t("toast_queue_empty"));
      return;
    }
    for (const item of items) await syncQueueItem(item.id);
  }

  async function renderHistory() {
    const items = await dbGetAll("history");
    const list = $("#history-list");
    if (!items.length) {
      list.innerHTML = `<div class="panel" style="color:var(--muted);">${escapeHtml(t("history_empty"))}</div>`;
      return;
    }
    list.innerHTML = items
      .slice(0, 40)
      .map((item) => {
        const isCloud = (item.engine || "").includes("cloud");
        const localInfo = !isCloud && !item.is_survey && item.class_id ? diseaseById(item.class_id) : {};
        const name = localInfo.name || item.name;
        const crop = localInfo.crop || item.crop;
        return `
          <div class="record-row">
            <img class="thumb" src="${item.thumbUrl}" alt="" />
            <div>
              <strong>${escapeHtml(name)}</strong>
              <span>${escapeHtml(crop)} · ${Math.round((item.confidence || 0) * 100)}% · ${escapeHtml(formatEngineLabel(item.engine))} · ${new Date(item.timestamp).toLocaleString()}</span>
            </div>
            <div class="record-btns">
              <button class="btn" type="button" data-open-hist="${item.id}">${escapeHtml(t("btn_view"))}</button>
            </div>
          </div>
        `;
      })
      .join("");

    $$("[data-open-hist]").forEach((btn) => {
      btn.onclick = () => {
        const hit = items.find((x) => x.id === Number(btn.dataset.openHist));
        if (hit && hit.surveySummary) {
          state.surveySummary = hit.surveySummary;
          renderSurveyReport(hit.surveySummary);
          switchView("survey");
          return;
        }
        if (hit && hit.result) {
          state.lastResult = hit.result;
          if (hit.thumbUrl) {
            $("#preview-img").src = hit.thumbUrl;
            $("#preview-img").hidden = false;
            $("#drop-empty").hidden = true;
            $("#dropzone").classList.add("has-image");
          }
          renderResult(hit.result);
          switchView("scan");
        }
      };
    });
  }

  // Disease Guide
  function renderDiseaseGuide() {
    const grid = $("#guide-grid");
    const entries = Object.keys(state.diseasesEn).filter((id) => !id.startsWith("Pepper"));
    const filtered = entries.filter((id) => {
      const enInfo = state.diseasesEn[id];
      const f = state.activeDiseaseFilter;
      if (f === "all") return true;
      if (f === "urgent") return enInfo.severity === "critical" || enInfo.severity === "high";
      if (f === "healthy") return enInfo.is_healthy;
      return enInfo.crop === f;
    });

    grid.innerHTML = filtered
      .map((id) => {
        const info = diseaseById(id);
        return `
          <article class="guide-item">
            <div class="guide-item-head">
              <h3>${escapeHtml(info.name)}</h3>
              <span class="guide-tag">${escapeHtml(info.crop)} · ${escapeHtml(severityLabel(info.severity))}</span>
            </div>
            <p>${escapeHtml(info.summary)}</p>
            <small><strong>${escapeHtml(t("key_signs"))}</strong> ${escapeHtml((info.symptoms || [])[0] || "")}</small>
            <small><strong>${escapeHtml(t("first_action"))}</strong> ${escapeHtml((info.organic_treatment || [])[0] || "")}</small>
          </article>
        `;
      })
      .join("");
  }

  function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast(t("toast_invalid_img"));
      return;
    }
    state.selectedFile = file;
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = URL.createObjectURL(file);
    $("#preview-img").src = state.previewUrl;
    $("#preview-img").hidden = false;
    $("#drop-empty").hidden = true;
    $("#dropzone").classList.add("has-image");
    $("#btn-analyze").disabled = false;
    updateAnalyzeButtonLabel();
  }

  function switchView(name) {
    $$(".view").forEach((v) => v.classList.remove("active"));
    $$(".tab").forEach((b) => b.classList.toggle("active", b.dataset.nav === name));
    const target = $(`#view-${name}`);
    if (target) target.classList.add("active");
  }

  function openSettings() {
    $("#setting-lang").value = state.lang;
    $("#setting-engine").value = state.localEngine;
    $("#setting-threshold").value = String(Math.round(state.threshold * 100));
    $("#threshold-val").textContent = String(Math.round(state.threshold * 100));
    $("#setting-api-key").value = state.apiKey;
    $("#settings-modal").classList.add("open");
  }

  function closeSettings() {
    $("#settings-modal").classList.remove("open");
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) {
      $("#offline-prep").hidden = true;
      return;
    }
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (event.data && event.data.type === "PRECACHE_DONE") {
            $("#offline-prep-text").textContent = t("offline_saved");
            $("#btn-cache-offline").textContent = t("offline_saved_btn");
            $("#btn-cache-offline").disabled = true;
            showToast(t("offline_saved"));
          }
        });
      })
      .catch(() => {});

    $("#btn-cache-offline").onclick = async () => {
      $("#btn-cache-offline").disabled = true;
      $("#btn-cache-offline").textContent = t("offline_downloading");
      try {
        await ensureBrowserOrt();
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: "PRECACHE_MODEL" });
        } else {
          $("#offline-prep-text").textContent = t("offline_loaded_mem");
          $("#btn-cache-offline").textContent = t("offline_saved_btn");
        }
      } catch (err) {
        $("#btn-cache-offline").disabled = false;
        $("#btn-cache-offline").textContent = t("btn_cache_offline");
        showToast(err.message);
      }
    };
  }

  function computeSurveyPlan() {
    const raw = Math.max(0.01, Number($("#sv-size")?.value || 1));
    const unit = $("#sv-unit")?.value || "ha";
    const purpose = $("#sv-purpose")?.value || "standard";
    const ha = unit === "timad" ? raw * 0.25 : unit === "m2" ? raw / 10000 : raw;

    let route = "W";
    let stops = 25;
    let perStop = 2;
    let blocks = 1;

    if (purpose === "quick") {
      route = ha < 0.25 ? "X" : "W";
      stops = ha < 0.25 ? 8 : ha <= 0.5 ? 10 : ha <= 1.0 ? 12 : Math.ceil(ha) * 10;
      perStop = 1;
      blocks = Math.max(1, Math.ceil(ha));
    } else if (ha < 0.25) {
      route = "X";
      stops = 10;
      perStop = 2;
    } else if (ha <= 0.5) {
      route = "W";
      stops = 15;
      perStop = 2;
    } else if (ha <= 1.0) {
      route = "W";
      stops = 25;
      perStop = 2;
    } else {
      route = "W";
      blocks = Math.ceil(ha);
      stops = 25;
      perStop = 2;
    }

    const total = blocks > 1 && purpose === "standard" ? blocks * 50 : stops * perStop;
    const blockTotal = stops * perStop;
    return { ha, route, stops, perStop, blocks, total, blockTotal, purpose };
  }

  function renderRouteSvg(route) {
    const svg = $("#sv-route-svg");
    if (!svg) return;
    if (route === "X") {
      svg.innerHTML = `
        <rect x="8" y="8" width="304" height="112" fill="#f4f3ef" stroke="#a8a59b" stroke-width="1.5"/>
        <rect x="22" y="20" width="276" height="88" fill="none" stroke="#c8c5bc" stroke-dasharray="4 3"/>
        <polyline points="32,28 288,100" fill="none" stroke="#22543d" stroke-width="2.2"/>
        <polyline points="32,100 288,28" fill="none" stroke="#22543d" stroke-width="2.2"/>
        ${[
          [38, 30], [96, 46], [160, 64], [224, 82], [282, 98],
          [38, 98], [96, 82], [224, 46], [282, 30],
        ]
          .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#22543d"/>`)
          .join("")}
      `;
    } else {
      svg.innerHTML = `
        <rect x="8" y="8" width="304" height="112" fill="#f4f3ef" stroke="#a8a59b" stroke-width="1.5"/>
        <rect x="22" y="20" width="276" height="88" fill="none" stroke="#c8c5bc" stroke-dasharray="4 3"/>
        <polyline points="28,28 92,100 160,28 228,100 292,28" fill="none" stroke="#22543d" stroke-width="2.2"/>
        ${[
          [28, 28], [60, 64], [92, 100], [126, 64], [160, 28],
          [194, 64], [228, 100], [260, 64], [292, 28],
        ]
          .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#22543d"/>`)
          .join("")}
      `;
    }
  }

  function renderSurveyPlan() {
    const box = $("#sv-plan-box");
    if (!box) return;
    const plan = computeSurveyPlan();
    const routeName = plan.route === "X" ? t("route_x_short") : t("route_w_short");
    const haStr = plan.ha < 0.1 ? plan.ha.toFixed(3) : plan.ha.toFixed(2);
    const blockNote = plan.blocks > 1 && plan.purpose === "standard" ? `<div>${escapeHtml(t("sv_plan_blocks")(plan.blocks))}</div>` : "";
    box.innerHTML = `
      <strong>${escapeHtml(t("sv_plan_main")(plan.stops, plan.perStop, plan.blockTotal))}${
      plan.blocks > 1 && plan.purpose === "standard" ? ` × ${plan.blocks} = ${plan.total}` : ""
    }</strong>
      <div>${escapeHtml(t("sv_plan_sub")(haStr, routeName))}</div>
      ${blockNote}
    `;
    $("#sv-route-title").textContent = plan.route === "X" ? t("route_x_title") : t("route_w_title");
    renderRouteSvg(plan.route);
    updateSurveyProgress();
  }

  function updateSurveyProgress() {
    const el = $("#sv-progress-text");
    if (!el) return;
    const plan = computeSurveyPlan();
    const n = state.surveyItems.length;
    el.textContent = `${n} / ${plan.total} ${t("sv_photos_word")}`;
    const pct = Math.min(100, Math.round((n / Math.max(1, plan.total)) * 100));
    $("#sv-progress-bar").style.width = `${pct}%`;
    $("#sv-progress-note").textContent = n >= plan.total ? t("sv_target_met") : t("sv_need_more")(plan.total - n);
    $("#sv-btn-run").disabled = n === 0;
    $("#sv-btn-clear").disabled = n === 0;
  }

  async function addSurveyFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith("image/"));
    if (!files.length) return;
    for (const file of files) {
      const thumbBlob = await compressImage(file, 200, 0.72);
      const thumbUrl = await blobToDataUrl(thumbBlob);
      state.surveyItems.push({ file, thumbUrl, result: null });
    }
    state.surveySummary = null;
    $("#sv-report").hidden = true;
    renderSurveyGrid();
    updateSurveyProgress();
  }

  function renderSurveyGrid() {
    const grid = $("#sv-thumb-grid");
    if (!grid) return;
    const plan = computeSurveyPlan();
    grid.innerHTML = state.surveyItems
      .map((item, idx) => {
        const stopNum = Math.floor(idx / plan.perStop) + 1;
        const layer = plan.perStop === 2 ? (idx % 2 === 0 ? t("sv_lower") : t("sv_upper")) : "";
        let cls = "sv-item";
        let tag = `${t("sv_stop_lbl")} ${stopNum}${layer ? ` · ${layer}` : ""}`;
        let sub = "";
        if (item.result) {
          const pred = item.result.top_prediction;
          const dInfo = diseaseById(pred.class_id);
          tag = dInfo.name || pred.name;
          sub = `${Math.round(pred.confidence * 100)}%${item.result.needs_cloud_review ? " · ?" : ""}`;
          if (pred.class_id.includes("Late_blight")) cls += " is-crit";
          else if (item.result.needs_cloud_review || !pred.is_healthy) cls += " is-warn";
          else cls += " is-ok";
        }
        return `
          <div class="${cls}">
            <button type="button" class="sv-del" data-sv-del="${idx}" aria-label="Remove">&times;</button>
            <img src="${item.thumbUrl}" alt="" />
            <div class="sv-tag">${escapeHtml(tag)}</div>
            ${sub ? `<div class="sv-sub">${escapeHtml(sub)}</div>` : ""}
          </div>
        `;
      })
      .join("");

    $$("[data-sv-del]").forEach((btn) => {
      btn.onclick = () => {
        state.surveyItems.splice(Number(btn.dataset.svDel), 1);
        state.surveySummary = null;
        $("#sv-report").hidden = true;
        renderSurveyGrid();
        updateSurveyProgress();
      };
    });
  }

  async function runSurveyBatch() {
    if (!state.surveyItems.length) return;
    const btnRun = $("#sv-btn-run");
    const statusEl = $("#sv-run-status");
    btnRun.disabled = true;
    statusEl.hidden = false;
    const t0 = performance.now();

    try {
      for (let i = 0; i < state.surveyItems.length; i++) {
        statusEl.textContent = t("sv_analyzing")(i + 1, state.surveyItems.length);
        const item = state.surveyItems[i];
        if (!item.result) {
          item.result = await runLocal(item.file);
        }
      }
      const elapsed = performance.now() - t0;
      statusEl.textContent = t("sv_done_status")(state.surveyItems.length, elapsed);

      const counts = {};
      let infected = 0;
      let unsure = 0;
      let lateBlight = 0;
      for (const item of state.surveyItems) {
        const pred = item.result.top_prediction;
        counts[pred.class_id] = (counts[pred.class_id] || 0) + 1;
        if (!pred.is_healthy && !pred.class_id.startsWith("Pepper")) infected++;
        if (pred.class_id.includes("Late_blight")) lateBlight++;
        if (item.result.needs_cloud_review) unsure++;
      }
      const total = state.surveyItems.length;
      const summary = {
        timestamp: Date.now(),
        total,
        infected,
        healthy: total - infected,
        incidencePct: Math.round((infected / total) * 100),
        healthyPct: Math.round(((total - infected) / total) * 100),
        unsure,
        lateBlight,
        counts,
      };
      state.surveySummary = summary;
      renderSurveyGrid();
      renderSurveyReport(summary);
    } catch (err) {
      statusEl.textContent = err.message || String(err);
    } finally {
      btnRun.disabled = false;
    }
  }

  function renderSurveyReport(sum) {
    const el = $("#sv-report");
    if (!el) return;
    let alertClass = "healthy";
    let alertText = t("sv_all_ok");
    if (sum.lateBlight > 0) {
      alertClass = "critical";
      alertText = t("sv_lb_alert");
    } else if (sum.incidencePct >= 20) {
      alertClass = "high";
      alertText = t("sv_high_alert");
    } else if (sum.incidencePct >= 5) {
      alertClass = "moderate";
      alertText = t("sv_mod_alert");
    } else if (sum.infected > 0) {
      alertClass = "moderate";
      alertText = t("sv_low_alert");
    }

    const rows = Object.entries(sum.counts)
      .sort((a, b) => b[1] - a[1])
      .map(([cid, cnt]) => {
        const info = diseaseById(cid);
        const pct = Math.round((cnt / sum.total) * 100);
        return `<tr><td>${escapeHtml(info.name || cid)}</td><td>${cnt}</td><td>${pct}%</td></tr>`;
      })
      .join("");

    el.innerHTML = `
      <div class="sv-report">
        <div class="sv-metrics">
          <div class="sv-metric"><strong>${sum.incidencePct}%</strong><span>${escapeHtml(t("sv_incidence"))}</span></div>
          <div class="sv-metric"><strong>${sum.healthyPct}%</strong><span>${escapeHtml(t("sv_healthy_pct"))}</span></div>
          <div class="sv-metric"><strong>${sum.unsure}</strong><span>${escapeHtml(t("sv_unsure"))}</span></div>
        </div>
        <div class="result-head ${alertClass}">
          <div style="font-size:0.88rem;font-weight:600;">${escapeHtml(alertText)}</div>
        </div>
        <h3 class="mini-h">${escapeHtml(t("sv_breakdown_h"))}</h3>
        <table class="plain-table">
          <thead><tr><th>${escapeHtml(t("sv_col_cond"))}</th><th>${escapeHtml(t("sv_col_count"))}</th><th>${escapeHtml(t("sv_col_pct"))}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="inline-actions" style="margin-top:10px;">
          ${sum.unsure > 0 ? `<button type="button" class="btn btn-cloud" id="sv-btn-queue-unsure">${escapeHtml(t("sv_queue_unsure")(sum.unsure))}</button>` : ""}
          <button type="button" class="btn" id="sv-btn-save-rep">${escapeHtml(t("sv_save_report"))}</button>
        </div>
      </div>
    `;
    el.hidden = false;

    const qBtn = $("#sv-btn-queue-unsure");
    if (qBtn) {
      qBtn.onclick = async () => {
        let added = 0;
        for (const item of state.surveyItems) {
          if (item.result && item.result.needs_cloud_review) {
            const compact = await compressImage(item.file, 1024, 0.82);
            const dataUrl = await blobToDataUrl(compact);
            await dbAdd("queue", {
              timestamp: Date.now(),
              dataUrl,
              sizeKb: Math.round(compact.size / 1024),
              class_id: item.result.top_prediction.class_id,
              localName: item.result.top_prediction.name,
              localConf: item.result.top_prediction.confidence,
            });
            added++;
          }
        }
        await renderQueue();
        showToast(t("sv_queued_n")(added));
      };
    }

    $("#sv-btn-save-rep").onclick = async () => {
      const topEntry = Object.entries(sum.counts).sort((a, b) => b[1] - a[1])[0];
      const topId = topEntry ? topEntry[0] : "Tomato_healthy";
      const thumbUrl = state.surveyItems[0]?.thumbUrl || "";
      await dbAdd("history", {
        timestamp: Date.now(),
        thumbUrl,
        is_survey: true,
        engine: "on-device-browser-onnx",
        class_id: topId,
        crop: `${t("tab_survey")} (${sum.total})`,
        name: `${t("tab_survey")}: ${sum.incidencePct}% ${t("sv_incidence")}`,
        confidence: sum.incidencePct / 100,
        severity: sum.lateBlight > 0 ? "critical" : sum.incidencePct >= 20 ? "high" : "moderate",
        result: null,
        surveySummary: sum,
      });
      await renderHistory();
      showToast(t("sv_report_saved"));
    };
  }

  // Drone ExG Canopy Stress Analyzer (works 100% offline on YDJA D73 snapshots)
  async function analyzeDroneSnapshot(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast(t("toast_invalid_img"));
      return;
    }
    const bitmap = await createImageBitmap(file);
    const maxW = 640;
    const scale = Math.min(1, maxW / bitmap.width);
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);

    const canvas = $("#dr-canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, w, h);
    if (bitmap.close) bitmap.close();

    const cols = 4;
    const rows = 3;
    const cw = Math.floor(w / cols);
    const ch = Math.floor(h / rows);
    const rowLetters = ["A", "B", "C"];
    const cells = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const imgData = ctx.getImageData(c * cw, r * ch, cw, ch).data;
        let exgSum = 0;
        let count = 0;
        for (let i = 0; i < imgData.length; i += 16) {
          const R = imgData[i];
          const G = imgData[i + 1];
          const B = imgData[i + 2];
          const s = R + G + B + 1;
          const rn = R / s;
          const gn = G / s;
          const bn = B / s;
          exgSum += 2 * gn - rn - bn;
          count++;
        }
        const exg = count ? exgSum / count : 0;
        cells.push({ r, c, label: `${rowLetters[r]}${c + 1}`, exg });
      }
    }

    const sorted = cells.map((x) => x.exg).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 0;
    const flagged = [];

    for (const cell of cells) {
      const diff = cell.exg - median;
      let stroke = "#2d7a4f";
      let fill = "rgba(45, 122, 79, 0.14)";
      if (diff < -0.055) {
        stroke = "#b91c1c";
        fill = "rgba(185, 28, 28, 0.28)";
        flagged.push(cell.label);
      } else if (diff < -0.025) {
        stroke = "#b45309";
        fill = "rgba(217, 119, 6, 0.22)";
      }
      ctx.fillStyle = fill;
      ctx.fillRect(cell.c * cw, cell.r * ch, cw, ch);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(cell.c * cw + 1, cell.r * ch + 1, cw - 2, ch - 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cell.c * cw + 4, cell.r * ch + 4, 48, 20);
      ctx.fillStyle = "#1c1f1d";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText(cell.label, cell.c * cw + 8, cell.r * ch + 18);
    }

    canvas.hidden = false;
    $("#dr-btn-clear").disabled = false;
    $("#dr-result").innerHTML = `
      <strong>${escapeHtml(flagged.length ? t("dr_flagged")(flagged) : t("dr_even"))}</strong>
      <div style="margin-top:4px;color:var(--muted);">${escapeHtml(t("dr_legend"))}</div>
    `;
  }

  async function refreshNodeStatus() {
    const box = $("#node-box");
    if (!box) return;
    try {
      const resp = await fetch("/api/system/status", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const latest = data.latest_reading;
      const risk = data.blight_risk || {};
      if (!latest) {
        box.innerHTML = `<p style="margin:0;">${escapeHtml(t("node_none"))}</p>`;
        return;
      }
      const sevClass = risk.risk_level === "high" ? "critical" : risk.risk_level === "moderate" ? "moderate" : "healthy";
      box.innerHTML = `
        <div class="node-grid">
          <div class="node-cell"><strong>${latest.temperature ?? "—"} °C</strong><span>${escapeHtml(t("node_temp"))}</span></div>
          <div class="node-cell"><strong>${latest.humidity ?? "—"}%</strong><span>${escapeHtml(t("node_hum"))}</span></div>
          <div class="node-cell"><strong>${latest.soil_moisture ?? "—"}%</strong><span>${escapeHtml(t("node_soil"))}</span></div>
          <div class="node-cell"><strong>${latest.solar_v ? latest.solar_v.toFixed(1) + " V" : "—"} · ${latest.pump_on ? "ON" : "OFF"}</strong><span>${escapeHtml(t("node_solar"))}</span></div>
        </div>
        <div class="result-head ${sevClass}" style="margin-bottom:0;">
          <div class="result-crop">${escapeHtml(t("node_risk"))}: ${escapeHtml(String(risk.risk_level || "unknown").toUpperCase())}</div>
          <div style="font-size:0.86rem;margin-top:4px;"><strong>${escapeHtml(t("node_irr"))}:</strong> <code>${escapeHtml(risk.recommended_irrigation || "normal")}</code></div>
          <div style="font-size:0.82rem;margin-top:3px;">${escapeHtml(t("node_rh_hrs"))}: ${risk.rh90_hours_last_24h ?? 0}</div>
          <div style="font-size:0.82rem;margin-top:4px;">${escapeHtml(risk.advice || "")}</div>
        </div>
      `;
    } catch {
      box.innerHTML = `<p style="margin:0;">${escapeHtml(t("node_none"))}</p>`;
    }
  }

  async function sendTestTelemetry() {
    try {
      const sample = {
        device_id: "esp32-demo",
        temperature: 16.5,
        humidity: 93,
        soil_moisture: 38,
        solar_v: 6.2,
        pump_on: false,
      };
      const resp = await fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      showToast(t("node_sim_sent"));
      await refreshNodeStatus();
    } catch (err) {
      showToast(err.message);
    }
  }

  function wireEvents() {
    $$("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        switchView(el.dataset.nav);
        if (el.dataset.nav === "drone") refreshNodeStatus();
      });
    });

    // Drone & ESP32 wiring
    $("#dr-btn-pick").onclick = () => $("#dr-input").click();
    $("#dr-input").onchange = (e) => {
      if (e.target.files[0]) analyzeDroneSnapshot(e.target.files[0]);
      e.target.value = "";
    };
    $("#dr-btn-clear").onclick = () => {
      $("#dr-canvas").hidden = true;
      $("#dr-btn-clear").disabled = true;
      $("#dr-result").textContent = t("dr_empty");
    };
    $("#node-btn-refresh").onclick = refreshNodeStatus;
    $("#node-btn-sim").onclick = sendTestTelemetry;

    // Field survey wiring
    ["#sv-size", "#sv-unit", "#sv-purpose"].forEach((sel) => {
      const node = $(sel);
      if (node) node.addEventListener("input", renderSurveyPlan);
      if (node) node.addEventListener("change", renderSurveyPlan);
    });
    $("#sv-btn-cam").onclick = () => $("#sv-input-cam").click();
    $("#sv-btn-multi").onclick = () => $("#sv-input-multi").click();
    $("#sv-input-cam").onchange = (e) => {
      addSurveyFiles(e.target.files);
      e.target.value = "";
    };
    $("#sv-input-multi").onchange = (e) => {
      addSurveyFiles(e.target.files);
      e.target.value = "";
    };
    $("#sv-btn-run").onclick = runSurveyBatch;
    $("#sv-btn-clear").onclick = () => {
      state.surveyItems = [];
      state.surveySummary = null;
      $("#sv-report").hidden = true;
      $("#sv-run-status").hidden = true;
      renderSurveyGrid();
      updateSurveyProgress();
    };

    $$(".lang-btn").forEach((btn) => {
      btn.onclick = () => setLanguage(btn.dataset.lang);
    });

    $$('input[name="mode"]').forEach((radio) => {
      radio.onchange = () => {
        state.mode = radio.value;
        $$("[data-mode-wrap]").forEach((lbl) => {
          lbl.classList.toggle("active", lbl.dataset.modeWrap === state.mode);
        });
        updateAnalyzeButtonLabel();
      };
    });

    $("#btn-camera").onclick = () => $("#input-camera").click();
    $("#btn-upload").onclick = () => $("#input-file").click();
    $("#input-camera").onchange = (e) => handleFile(e.target.files[0]);
    $("#input-file").onchange = (e) => handleFile(e.target.files[0]);

    const dz = $("#dropzone");
    dz.addEventListener("click", () => {
      if (!state.selectedFile) $("#input-file").click();
    });
    dz.addEventListener("dragover", (e) => {
      e.preventDefault();
      dz.classList.add("dragover");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      if (e.dataTransfer && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });

    $("#btn-analyze").onclick = () => analyzeCurrentPhoto();

    $$("#view-guide [data-filter]").forEach((btn) => {
      btn.onclick = () => {
        state.activeDiseaseFilter = btn.dataset.filter;
        $$("#view-guide [data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderDiseaseGuide();
      };
    });

    $("#btn-sync-all").onclick = syncAllQueued;
    $("#btn-clear-history").onclick = async () => {
      await dbClear("history");
      await renderHistory();
      showToast(t("toast_cleared"));
    };

    $("#btn-open-settings").onclick = openSettings;
    $("#btn-close-settings").onclick = closeSettings;
    $("#settings-modal").onclick = (e) => {
      if (e.target.id === "settings-modal") closeSettings();
    };
    $("#setting-threshold").oninput = (e) => {
      $("#threshold-val").textContent = e.target.value;
    };
    $("#btn-save-settings").onclick = () => {
      state.localEngine = $("#setting-engine").value;
      state.threshold = Number($("#setting-threshold").value) / 100;
      state.apiKey = $("#setting-api-key").value.trim();
      localStorage.setItem("cg_local_engine", state.localEngine);
      localStorage.setItem("cg_threshold", String(Math.round(state.threshold * 100)));
      localStorage.setItem("cg_gemini_key", state.apiKey);
      setLanguage($("#setting-lang").value);
      closeSettings();
      showToast(t("toast_saved"));
    };

    window.addEventListener("online", () => {
      updateStatusLine();
      checkServerHealth();
      showToast(t("toast_online"));
    });
    window.addEventListener("offline", () => {
      updateStatusLine();
      showToast(t("toast_offline"));
    });
  }

  async function init() {
    wireEvents();
    registerServiceWorker();
    await loadMetadata();
    applyTranslations();
    await checkServerHealth();
    ensureBrowserOrt().catch(() => {});
  }

  init().catch((err) => {
    console.error("CropGuard init failed:", err);
    showToast(err.message || String(err));
  });
})();
