(function () {
  "use strict";

  /* ---------- 12 המקומות ---------- */
  var PLACES = [
    { id: "port", name: "נמל תל אביב", en: "Tel Aviv Port", sign: "הנמל", cat: "food", lat: 32.0965, lng: 34.7733,
      about: "טיילת עץ רחבה מול הים, עם מסעדות, קפה ורוח טובה.", kids: "מתאים לילדים" },
    { id: "sarona", name: "שרונה מרקט", en: "Sarona Market", sign: "שרונה", cat: "food", lat: 32.0715, lng: 34.7868,
      about: "שוק אוכל מקורה וממוזג, ליד בתי המושבה הגרמנית המשוחזרים.", kids: "מתאים לילדים" },
    { id: "carmel", name: "שוק הכרמל", en: "Carmel Market", sign: "שוק הכרמל", cat: "food", lat: 32.0687, lng: 34.7690,
      about: "השוק הכי מוכר בעיר: צבעים, צעקות, פירות ואוכל רחוב.", kids: "מתאים לילדים, אבל צפוף ופחות נוח עם עגלה" },
    { id: "levinsky", name: "שוק לוינסקי", en: "Levinsky Market", sign: "לוינסקי", cat: "food", lat: 32.0602, lng: 34.7726,
      about: "תבלינים, בורקס ומעדנים בלב שכונת פלורנטין.", kids: "מתאים לילדים" },
    { id: "metzitzim", name: "חוף מציצים", en: "Metzitzim Beach", sign: "מציצים", cat: "beach", lat: 32.0936, lng: 34.7710,
      about: "חוף קטן ונינוח ליד הנמל, עם מים רדודים יחסית ומתקני משחק.", kids: "מתאים לילדים" },
    { id: "gordon", name: "חוף גורדון", en: "Gordon Beach", sign: "גורדון", cat: "beach", lat: 32.0828, lng: 34.7675,
      about: "חוף מרכזי ותוסס, ליד המרינה ובריכת מי הים.", kids: "מתאים לילדים" },
    { id: "frishman", name: "חוף פרישמן", en: "Frishman Beach", sign: "פרישמן", cat: "beach", lat: 32.0803, lng: 34.7669,
      about: "חול, שמשיות ומשחקי מטקות ממש בסוף רחוב פרישמן.", kids: "מתאים לילדים" },
    { id: "jerusalem", name: "חוף ירושלים", en: "Jerusalem Beach", sign: "ירושלים", cat: "beach", lat: 32.0739, lng: 34.7642,
      about: "חוף רחב וקרוב למרכז, נוח לשקיעה אחרי יום בעיר.", kids: "מתאים לילדים" },
    { id: "museum", name: "מוזיאון תל אביב לאמנות", en: "Tel Aviv Museum of Art", sign: "מוזיאון תל אביב", cat: "culture", lat: 32.0773, lng: 34.7869,
      about: "אמנות ישראלית ובינלאומית בבניין שהוא בעצמו יצירה.", kids: "מתאים לילדים, יש גם פעילויות למשפחות" },
    { id: "habima", name: "תיאטרון הבימה", en: "Habima Theatre", sign: "הבימה", cat: "culture", lat: 32.0725, lng: 34.7793,
      about: "התיאטרון הלאומי, מול כיכר עם גן שקוע ונעים.", kids: "תלוי בהצגה, כדאי לבדוק מראש" },
    { id: "eretz", name: "מוזיאון ארץ ישראל", en: "Eretz Israel Museum", sign: "ארץ ישראל", cat: "culture", lat: 32.1028, lng: 34.7956,
      about: "ביתנים של ארכיאולוגיה ותרבות, גנים ופלנטריום ברמת אביב.", kids: "מתאים לילדים" },
    { id: "clock", name: "מגדל השעון ביפו", en: "Jaffa Clock Tower", sign: "מגדל השעון", cat: "culture", lat: 32.0556, lng: 34.7566,
      about: "מגדל מתחילת המאה ה-20, ונקודת פתיחה מצוינת לטיול ביפו העתיקה.", kids: "מתאים לילדים" }
  ];

  var CATEGORY_NAMES = { food: "אוכל", beach: "חופים", culture: "תרבות" };

  var STORE_MAPS = "tlvGuide.mapsKey";
  var STORE_GEMINI = "tlvGuide.geminiKey";
  var MODEL = "gemini-3.8-flash";
  var FALLBACK_MODEL = "gemini-3.5-flash-lite";

  var LOADING_LINES = [
    "המדריך מזמין קפה הפוך וחושב…",
    "המדריך מחפש חניה. זה ייקח רגע…",
    "המדריך שואל את השכנה מהקומה השנייה…",
    "המדריך מנער חול מהסנדלים…"
  ];

  function $(id) { return document.getElementById(id); }

  var app = $("app");
  var gate = $("gate");
  var mapsInput = $("mapsKey");
  var geminiInput = $("geminiKey");
  var answerBox = $("answerBox");
  var answerText = $("answerText");
  var questionInput = $("question");
  var askButton = $("askButton");

  var mapsKey = readKey(STORE_MAPS);
  var geminiKey = readKey(STORE_GEMINI);

  var map = null;
  var infoWindow = null;
  var markers = {};
  var listItems = {};
  var selectedId = null;
  var currentFilter = "all";
  var history = [];
  var busy = false;

  /* ---------- שמירת מפתחות ---------- */
  function readKey(name) {
    try { return window.localStorage.getItem(name) || ""; }
    catch (e) { return ""; }
  }

  function saveKeys(maps, gemini) {
    try {
      window.localStorage.setItem(STORE_MAPS, maps);
      window.localStorage.setItem(STORE_GEMINI, gemini);
      return window.localStorage.getItem(STORE_MAPS) === maps &&
             window.localStorage.getItem(STORE_GEMINI) === gemini;
    } catch (e) {
      return false;
    }
  }

  // מסיר רווחים וגם תווי כיוון נסתרים שנדבקים בהעתקה
  function cleanKey(value) {
    return value.replace(/[\s\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");
  }

  /* ---------- מסך הפתיחה ---------- */
  function openGate() {
    if (gate.hidden) {
      mapsInput.value = mapsKey;
      geminiInput.value = geminiKey;
      gate.hidden = false;
      app.inert = true;
    }
    $("gateClose").hidden = !(mapsKey || geminiKey);
  }

  function closeGate() {
    gate.hidden = true;
    app.inert = false;
    ["mapsError", "geminiError", "gateError"].forEach(function (id) { $(id).textContent = ""; });
  }

  function rejectKey(which) {
    openGate();
    var errorId = which === "maps" ? "mapsError" : "geminiError";
    $(errorId).textContent = which === "maps"
      ? "המפתח למפה נדחה. בדקו שהעתקתם את כולו, או הביאו מפתח חדש."
      : "המפתח לצ'אט נדחה. בדקו שהעתקתם את כולו, או הביאו מפתח חדש.";
    (which === "maps" ? mapsInput : geminiInput).focus();
  }

  $("gateForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var maps = cleanKey(mapsInput.value);
    var gemini = cleanKey(geminiInput.value);
    mapsInput.value = maps;
    geminiInput.value = gemini;

    ["mapsError", "geminiError", "gateError"].forEach(function (id) { $(id).textContent = ""; });

    if (!maps && !gemini) {
      $("gateError").textContent = "צריך להדביק לפחות מפתח אחד.";
      mapsInput.focus();
      return;
    }

    var valid = true;
    var notAKey = "זה לא נראה כמו מפתח. מפתח מורכב מאותיות באנגלית, מספרים וסימנים בלבד.";
    if (maps && !/^[\x21-\x7E]+$/.test(maps)) { $("mapsError").textContent = notAKey; valid = false; }
    if (gemini && !/^[\x21-\x7E]+$/.test(gemini)) { $("geminiError").textContent = notAKey; valid = false; }
    if (!valid) return;

    if (!saveKeys(maps, gemini)) {
      $("gateError").textContent = "הדפדפן לא מאפשר לשמור את המפתחות. כדאי לנסות בחלון רגיל ולא בחלון פרטי.";
      return;
    }
    window.location.reload();
  });

  $("gateClose").addEventListener("click", closeGate);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !gate.hidden && (mapsKey || geminiKey)) closeGate();
  });

  document.querySelectorAll("[data-open-gate]").forEach(function (button) {
    button.addEventListener("click", function () {
      openGate();
      (mapsKey ? geminiInput : mapsInput).focus();
    });
  });

  /* ---------- רשימה, סינון ובחירה ---------- */
  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function findPlace(id) {
    return PLACES.filter(function (p) { return p.id === id; })[0] || null;
  }

  function buildList() {
    var list = $("placeList");
    PLACES.forEach(function (place) {
      var item = element("li", "cat-" + place.cat);
      var button = element("button", "place");
      button.type = "button";

      var english = element("span", "place-en", place.en);
      english.lang = "en";

      button.appendChild(element("span", "place-name", place.name));
      button.appendChild(english);
      button.appendChild(element("span", "place-more", place.about + " " + place.kids + "."));
      button.addEventListener("click", function () { selectPlace(place.id); });

      item.appendChild(button);
      list.appendChild(item);
      listItems[place.id] = item;
    });
  }

  function isVisible(place) {
    return currentFilter === "all" || place.cat === currentFilter;
  }

  function setFilter(filter) {
    currentFilter = filter;
    document.querySelectorAll(".filter").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    });
    PLACES.forEach(function (place) {
      var visible = isVisible(place);
      listItems[place.id].hidden = !visible;
      if (markers[place.id]) markers[place.id].map = visible ? map : null;
    });
    var selected = findPlace(selectedId);
    if (infoWindow && selected && !isVisible(selected)) infoWindow.close();
  }

  document.querySelectorAll(".filter").forEach(function (button) {
    button.addEventListener("click", function () { setFilter(button.dataset.filter); });
  });

  function selectPlace(id) {
    var place = findPlace(id);
    if (!place) return;
    if (!isVisible(place)) setFilter("all");
    selectedId = id;

    PLACES.forEach(function (p) {
      var isSelected = p.id === id;
      listItems[p.id].firstChild.setAttribute("aria-current", String(isSelected));
      if (markers[p.id]) {
        markers[p.id].content.classList.toggle("is-selected", isSelected);
        markers[p.id].zIndex = isSelected ? 1000 : 1;
      }
    });

    showOnMap(place);
  }

  function showOnMap(place) {
    if (!map || !markers[place.id]) return;
    map.setZoom(15);
    map.panTo({ lat: place.lat, lng: place.lng });

    var popup = element("div", "popup cat-" + place.cat);
    popup.appendChild(element("h3", "", place.name));
    popup.appendChild(element("p", "", place.about));
    popup.appendChild(element("p", "kids", place.kids));

    infoWindow.setContent(popup);
    infoWindow.open({ map: map, anchor: markers[place.id] });
  }

  /* ---------- מפה ---------- */
  function showMapMessage(title, text, buttonLabel) {
    $("mapMessageTitle").textContent = title;
    $("mapMessageText").textContent = text;
    $("mapMessageButton").textContent = buttonLabel;
    $("mapMessage").hidden = false;
  }

  function mapLoadFailed() {
    showMapMessage(
      "המפה לא נטענה",
      navigator.onLine
        ? "לא הצלחנו להגיע למפות של Google. נסו לרענן את העמוד."
        : "אין חיבור לאינטרנט. התחברו ורעננו את העמוד.",
      "החלפת מפתחות"
    );
  }

  // Google קוראת לפונקציה הזו כשהמפתח למפה נדחה
  window.gm_authFailure = function () {
    showMapMessage("המפתח למפה נדחה", "צריך להדביק מפתח תקין כדי לראות את המפה.", "החלפת המפתח למפה");
    rejectKey("maps");
  };

  window.initTripMap = async function () {
    try {
      var mapsLibrary = await google.maps.importLibrary("maps");
      var markerLibrary = await google.maps.importLibrary("marker");

      map = new mapsLibrary.Map($("map"), {
        center: { lat: 32.078, lng: 34.776 },
        zoom: 13,
        mapId: "DEMO_MAP_ID",
        gestureHandling: "greedy",
        mapTypeControl: false,
        streetViewControl: false
      });
      infoWindow = new mapsLibrary.InfoWindow();

      PLACES.forEach(function (place) {
        var sign = element("div", "sign cat-" + place.cat, place.sign);
        var marker = new markerLibrary.AdvancedMarkerElement({
          map: isVisible(place) ? map : null,
          position: { lat: place.lat, lng: place.lng },
          content: sign,
          title: place.name,
          gmpClickable: true
        });
        marker.addEventListener("gmp-click", function () { selectPlace(place.id); });
        markers[place.id] = marker;
      });

      // אם כבר נבחר מקום לפני שהמפה הייתה מוכנה
      if (selectedId) selectPlace(selectedId);
    } catch (error) {
      console.error(error);
      mapLoadFailed();
    }
  };

  function loadMap() {
    var script = document.createElement("script");
    script.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(mapsKey) +
      "&v=weekly&language=he&region=IL&loading=async&callback=initTripMap";
    script.async = true;
    script.onerror = mapLoadFailed;
    document.head.appendChild(script);
  }

  /* ---------- צ'אט עם Gemini ---------- */
  function systemPrompt() {
    var list = PLACES.map(function (p) {
      return p.id + " | " + p.name + " | " + p.en + " | " + CATEGORY_NAMES[p.cat] + " | " + p.about + " | " + p.kids;
    }).join("\n");

    return "אתה מדריך טיולים חביב ושנון בתל אביב. ענה בעברית.\n" +
      "בחר מקום אחד בלבד מהרשימה שמתאים לשאלה, גם לפי השיחה הקודמת.\n" +
      "החזר רק JSON, בלי טקסט נוסף, במבנה: {\"placeId\": \"...\", \"answer\": \"...\"}\n" +
      "placeId הוא המזהה באנגלית מהעמודה הראשונה. answer היא תשובה קצרה בעברית, עד שלושה משפטים, עם קצת הומור.\n" +
      "אל תמציא שעות פתיחה, מחירים או מזג אוויר.\n\n" +
      "הרשימה (מזהה | שם | שם באנגלית | קטגוריה | תיאור | ילדים):\n" + list;
  }

  // מוצא את אובייקט ה-JSON גם אם יש טקסט לפניו ואחריו
  function extractJson(text) {
    for (var start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
      for (var end = text.lastIndexOf("}"); end > start; end = text.lastIndexOf("}", end - 1)) {
        try {
          var value = JSON.parse(text.slice(start, end + 1));
          if (value && value.placeId) return value;
        } catch (e) { /* ממשיכים לנסות */ }
      }
    }
    return null;
  }

  async function callGemini(model, contents) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 45000);
    try {
      var response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt() }] },
            contents: contents,
            generationConfig: { responseMimeType: "application/json" }
          }),
          signal: controller.signal
        }
      );
      var data = await response.json().catch(function () { return null; });
      return { status: response.status, ok: response.ok, data: data };
    } finally {
      clearTimeout(timer);
    }
  }

  function showAnswer(text, kind) {
    answerBox.className = "answer" + (kind ? " is-" + kind : "");
    answerText.textContent = text;
  }

  function setBusy(value) {
    busy = value;
    askButton.disabled = value;
    document.querySelectorAll(".idea").forEach(function (b) { b.disabled = value; });
  }

  async function ask(question) {
    if (busy || !question) return;
    if (!navigator.onLine) {
      showAnswer("אין חיבור לאינטרנט. התחברו ושאלו שוב.", "error");
      return;
    }

    setBusy(true);
    showAnswer(LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)], "loading");

    var userTurn = { role: "user", parts: [{ text: question }] };
    var contents = history.concat(userTurn);

    try {
      var result = await callGemini(MODEL, contents);
      if (result.status === 429 || result.status === 503) {
        result = await callGemini(FALLBACK_MODEL, contents);
      }

      if (!result.ok) {
        handleChatError(result);
        return;
      }

      var parts = (((result.data || {}).candidates || [])[0] || {}).content;
      var text = ((parts && parts.parts) || [])
        .filter(function (p) { return !p.thought; })
        .map(function (p) { return p.text || ""; })
        .join("");

      var reply = extractJson(text);
      var place = reply && findPlace(reply.placeId);
      if (!place || typeof reply.answer !== "string" || !reply.answer.trim()) {
        showAnswer("המדריך קצת התבלבל בסמטאות. נסו לשאול שוב.", "error");
        return;
      }

      history.push(userTurn, {
        role: "model",
        parts: [{ text: JSON.stringify({ placeId: place.id, answer: reply.answer }) }]
      });
      history = history.slice(-20);

      showAnswer(reply.answer.trim(), "fresh");
      questionInput.value = "";
      selectPlace(place.id);
    } catch (error) {
      console.error(error);
      showAnswer(
        error.name === "AbortError"
          ? "המדריך לא ענה בזמן. נסו שוב."
          : "לא הצלחנו להגיע למדריך. בדקו את החיבור לאינטרנט ונסו שוב.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  }

  function handleChatError(result) {
    var status = result.status;
    var badKey = status === 401 || status === 403 ||
      (status === 400 && JSON.stringify(result.data).indexOf("API_KEY_INVALID") !== -1);

    if (badKey) {
      showAnswer("המפתח לצ'אט נדחה. צריך להחליף אותו כדי לדבר עם המדריך.", "error");
      rejectKey("gemini");
    } else if (status === 429) {
      showAnswer("נגמרה המכסה לבינתיים, או ששאלתם מהר מדי. חכו דקה ונסו שוב.", "error");
    } else if (status === 503) {
      showAnswer("המדריך עמוס כרגע, כל העיר שואלת אותו. נסו שוב בעוד רגע.", "error");
    } else {
      showAnswer("משהו השתבש אצל המדריך (שגיאה " + status + "). נסו שוב.", "error");
    }
  }

  $("askForm").addEventListener("submit", function (event) {
    event.preventDefault();
    ask(questionInput.value.trim());
  });

  document.querySelectorAll(".idea").forEach(function (button) {
    button.addEventListener("click", function () {
      questionInput.value = button.textContent;
      ask(button.textContent);
    });
  });

  /* ---------- אינטרנט ---------- */
  function updateOnline() { $("offlineBanner").hidden = navigator.onLine; }
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);

  /* ---------- התחלה ---------- */
  buildList();
  updateOnline();

  if (!mapsKey && !geminiKey) {
    openGate();
    return;
  }

  if (mapsKey) {
    loadMap();
  } else {
    showMapMessage("חסר מפתח למפה", "הצ'אט והרשימה עובדים. כדי לראות את המפה צריך להדביק גם מפתח למפה.", "להוסיף מפתח למפה");
  }

  if (!geminiKey) {
    $("chatLive").hidden = true;
    $("chatMissing").hidden = false;
  }
})();
