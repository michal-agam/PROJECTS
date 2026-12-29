(function () {
  "use strict";

  var PLACES = [];   // המקומות של העיר הנוכחית, נטענים מ-Gemini

  var CATEGORY_NAMES = { food: "אוכל", beach: "חופים", culture: "תרבות", nature: "טבע", attraction: "אטרקציות", fun: "בילוי וקניות" };
  var BUILT_IN = Object.keys(CATEGORY_NAMES);
  var customCats = readList("tlvGuide.categories").filter(function (c) { return c && c.key && c.name; });
  var hiddenCats = readList("tlvGuide.hiddenCats");
  var savedCities = readList("tlvGuide.cities").filter(function (c) { return c && c.city && c.country; });
  customCats.forEach(function (c) { CATEGORY_NAMES[c.key] = c.name; });

  function readList(name) {
    try {
      var value = JSON.parse(window.localStorage.getItem(name));
      return Array.isArray(value) ? value : [];
    } catch (e) { return []; }
  }

  // קטגוריה שהמשתמש הוסיף מקבלת צבע משלה
  function catClass(cat) { return "cat-" + (BUILT_IN.indexOf(cat) === -1 ? "custom" : cat); }

  var here = { city: "", country: "", lat: null, lng: null };  // עדיין לא ידוע איפה
  var locateRun = 0;
  var meMarker = null;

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

  var serverKeys = false;  // המפתחות בשרת, והמבקר לא מתבקש להביא כלום
  var map = null;
  var infoWindow = null;
  var markers = {};
  var listItems = {};
  var selectedId = null;
  var currentFilter = "all";
  var chatHistory = [];
  var busy = false;
  var plan = null;        // מערך ימים, בכל יום רשימת עצירות
  var planDay = 0;
  var routeLine = null;
  var savedPlaces = null;   // הרשימה של העיר בזמן שמוצג תכנון
  var markerClass = null;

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
    if (serverKeys) return;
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
    if (serverKeys) return;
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
    list.textContent = "";
    listItems = {};
    PLACES.forEach(function (place) {
      var item = element("li", catClass(place.cat));
      var button = element("button", "place");
      button.type = "button";
      var english = element("span", "place-en", place.en);
      english.lang = "en";
      button.appendChild(element("span", "place-name", place.name));
      button.appendChild(english);
      button.appendChild(element("span", "place-more", place.about + " " + place.kids + "."));
      button.addEventListener("click", function () { selectPlace(place.id); });
      var add = element("button", "add-route", route.indexOf(place.id) === -1 ? "הוספה למסלול" : "הסרה מהמסלול");
      add.type = "button";
      add.addEventListener("click", function () { toggleRoute(place.id); });
      item.appendChild(button);
      item.appendChild(add);
      list.appendChild(item);
      listItems[place.id] = item;
    });
  }

  function buildFilters() {
    var box = $("filters");
    box.textContent = "";
    ["all"].concat(Object.keys(CATEGORY_NAMES)).forEach(function (cat) {
      var custom = cat !== "all" && BUILT_IN.indexOf(cat) === -1;
      // כל הקטגוריות מוצגות, חוץ מרגילות שהוסרו
      if (cat !== "all" && !custom && hiddenCats.indexOf(cat) !== -1) return;
      var name = cat === "all" ? "הכול" : CATEGORY_NAMES[cat];
      var button = element("button", "filter" + (cat === "all" ? "" : " " + catClass(cat)), name);
      button.type = "button";
      button.dataset.filter = cat;
      button.setAttribute("aria-pressed", String(cat === currentFilter));
      button.addEventListener("click", function () {
        setFilter(cat);
        if (cat !== "all") loadCategory(cat);
      });
      if (cat === "all") { box.appendChild(button); return; }

      var chip = element("span", "chip");
      var remove = element("button", "chip-remove", "✕");
      remove.type = "button";
      remove.setAttribute("aria-label", "הסרת הקטגוריה " + name);
      remove.addEventListener("click", function () { removeCategory(cat); });
      chip.appendChild(button);
      chip.appendChild(remove);
      box.appendChild(chip);
    });
    $("catRestore").hidden = !hiddenCats.length;
  }

  function saveCategories() {
    savePreference("tlvGuide.categories", JSON.stringify(customCats));
    savePreference("tlvGuide.hiddenCats", JSON.stringify(hiddenCats));
  }

  function redraw() {
    buildList();
    buildFilters();
    buildMarkers();
    refreshVisibility();
    refreshRouteBox();
  }

  function removeCategory(cat) {
    closePlan();
    if (BUILT_IN.indexOf(cat) === -1) {
      customCats = customCats.filter(function (c) { return c.key !== cat; });
      delete CATEGORY_NAMES[cat];
      PLACES = PLACES.filter(function (p) { return p.cat !== cat; });
    } else {
      hiddenCats.push(cat);
    }
    route = route.filter(function (id) {
      var place = findPlace(id);
      return place && hiddenCats.indexOf(place.cat) === -1;
    });
    eraseRoute();
    if (infoWindow) infoWindow.close();
    currentFilter = "all";
    saveCategories();
    redraw();
    $("catStatus").textContent = "";
  }

  // מביא מ-Gemini מקומות לקטגוריה אישית בעיר הנוכחית
  async function loadCategory(cat) {
    if (busy || PLACES.some(function (p) { return p.cat === cat; })) return;
    var status = $("catStatus");
    if (!here.city) { status.textContent = "קודם בחרו עיר או לחצו על \"המיקום שלי\"."; return; }
    if (!geminiKey) { status.textContent = "כדי לטעון מקומות צריך מפתח לצ'אט."; return; }
    var city = here;
    var name = CATEGORY_NAMES[cat];
    setBusy(true);
    status.textContent = "🔎 מחפש " + name + " ב" + city.city + "…";
    try {
      var reply = await askJson(
        "החזר רק JSON: {\"places\":[" + PLACE_JSON + "]}. עד 15 מקומות אמיתיים בלבד מהסוג המבוקש, בעיר שצוינה. אם אינך מכיר, החזר רשימה ריקה. אל תמציא.",
        "עיר: " + city.city + ", " + city.country + ". סוג המקום: " + name, "places");
      if (city !== here || !CATEGORY_NAMES[cat]) return;
      var found = (reply.places || []).map(cleanPlace).filter(Boolean);
      if (!found.length) { status.textContent = "לא מצאתי " + name + " ב" + city.city + "."; return; }
      closePlan();
      found.forEach(function (p) { p.cat = cat; });
      addPlaces(found).forEach(function (p) { p.cat = cat; });
      redraw();
      setFilter(cat);
      fitPlaces(PLACES.filter(isVisible));
      status.textContent = "";
    } catch (error) {
      status.textContent = errorText(error);
    } finally {
      setBusy(false);
    }
  }

  $("catForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var name = $("catName").value.trim();
    if (!name || busy) return;
    var existing = Object.keys(CATEGORY_NAMES).filter(function (k) { return CATEGORY_NAMES[k] === name; })[0];
    var cat = existing || "u" + Date.now().toString(36);
    if (!existing) {
      customCats.push({ key: cat, name: name });
      CATEGORY_NAMES[cat] = name;
    }
    hiddenCats = hiddenCats.filter(function (k) { return k !== cat; });
    saveCategories();
    $("catName").value = "";
    redraw();
    setFilter(cat);
    loadCategory(cat);
  });

  $("catRestore").addEventListener("click", function () {
    hiddenCats = [];
    saveCategories();
    redraw();
  });

  function stopNumber(id) {
    if (!plan) return 0;
    return plan[planDay].stops.map(function (s) { return s.place.id; }).indexOf(id) + 1;
  }

  function isVisible(place) {
    if (plan) return stopNumber(place.id) > 0;
    if (hiddenCats.indexOf(place.cat) !== -1) return false;
    return currentFilter === "all" || place.cat === currentFilter;
  }

  function setFilter(filter) {
    closePlan();
    currentFilter = filter;
    document.querySelectorAll("#filters .filter").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    });
    refreshVisibility();
  }

  function refreshVisibility() {
    PLACES.forEach(function (place) {
      var visible = isVisible(place);
      var number = stopNumber(place.id);
      listItems[place.id].hidden = !visible;
      var marker = markers[place.id];
      if (marker) {
        marker.map = visible ? map : null;
        marker.content.textContent = number ? number + ". " + place.sign : place.sign;
      }
    });
    var selected = findPlace(selectedId);
    if (infoWindow && selected && !isVisible(selected)) infoWindow.close();
  }

  function selectPlace(id) {
    var place = findPlace(id);
    if (!place) return;
    if (!plan && hiddenCats.indexOf(place.cat) !== -1) {
      hiddenCats = hiddenCats.filter(function (k) { return k !== place.cat; });
      saveCategories();
      buildFilters();
      refreshVisibility();
    }
    if (!isVisible(place)) setFilter("all");
    document.querySelectorAll(".stop").forEach(function (stop) {
      stop.setAttribute("aria-current", String(stop.dataset.id === id));
    });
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

    var popup = element("div", "popup " + catClass(place.cat));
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
    showMapMessage("המפה לא זמינה כרגע", serverKeys ? "נסו שוב מאוחר יותר." : "צריך להדביק מפתח תקין כדי לראות את המפה.", "החלפת המפתח למפה");
    rejectKey("maps");
  };

  window.initTripMap = async function () {
    try {
      var mapsLibrary = await google.maps.importLibrary("maps");
      var markerLibrary = await google.maps.importLibrary("marker");

      map = new mapsLibrary.Map($("map"), {
        center: here.lat === null ? { lat: 20, lng: 10 } : { lat: here.lat, lng: here.lng },
        zoom: here.lat === null ? 2 : 13,
        mapId: "DEMO_MAP_ID",
        gestureHandling: "greedy",
        mapTypeControl: false,
        streetViewControl: false
      });
      infoWindow = new mapsLibrary.InfoWindow();
      markerClass = markerLibrary.AdvancedMarkerElement;

      buildMarkers();
      showMe();

      walkLine = new mapsLibrary.Polyline({ strokeColor: "#6a3fb5", strokeWeight: 5, strokeOpacity: 0.85 });
      routeLine = new mapsLibrary.Polyline({ strokeColor: "#2b2350", strokeWeight: 4, strokeOpacity: 0.8 });
      if (plan) showDay(planDay);

      // אם כבר נבחר מקום לפני שהמפה הייתה מוכנה
      if (selectedId) selectPlace(selectedId);
    } catch (error) {
      console.error(error);
      mapLoadFailed();
    }
  };

  function buildMarkers() {
    Object.keys(markers).forEach(function (id) { markers[id].map = null; });
    markers = {};
    if (!map) return;
    PLACES.forEach(function (place) {
      var marker = new markerClass({
        map: isVisible(place) ? map : null,
        position: { lat: place.lat, lng: place.lng },
        content: element("div", "sign " + catClass(place.cat), place.sign),
        title: place.name,
        gmpClickable: true
      });
      marker.addEventListener("gmp-click", function () { selectPlace(place.id); });
      markers[place.id] = marker;
    });
  }

  function loadMap() {
    var script = document.createElement("script");
    script.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(mapsKey) +
      "&v=weekly&language=he&region=IL&loading=async&callback=initTripMap";
    script.async = true;
    script.onerror = mapLoadFailed;
    document.head.appendChild(script);
  }

  /* ---------- צ'אט עם Gemini ---------- */
  // מוצא את אובייקט ה-JSON גם אם יש טקסט לפניו ואחריו
  function extractJson(text, key) {
    for (var start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
      for (var end = text.lastIndexOf("}"); end > start; end = text.lastIndexOf("}", end - 1)) {
        try {
          var value = JSON.parse(text.slice(start, end + 1));
          if (value && value[key]) return value;
        } catch (e) { /* ממשיכים לנסות */ }
      }
    }
    return null;
  }

  function responseText(data) {
    var content = (((data || {}).candidates || [])[0] || {}).content;
    return ((content && content.parts) || [])
      .filter(function (p) { return !p.thought; })
      .map(function (p) { return p.text || ""; })
      .join("");
  }

  // שולח ל-Gemini, ואם הוא עמוס מנסה פעם אחת את מודל הגיבוי
  async function requestGemini(contents, instruction) {
    var result;
    try {
      result = await callGemini(MODEL, contents, instruction);
    } catch (error) {
      if (error.name !== "AbortError") throw error;
      result = { status: 503 };  // לא ענה בזמן: מנסים את מודל הגיבוי
    }
    if (result.status === 429 || result.status === 503) {
      result = await callGemini(FALLBACK_MODEL, contents, instruction);
    }
    return result;
  }

  async function callGemini(model, contents, instruction) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 45000);
    try {
      var response = await fetch(
        geminiUrl(model),
        {
          method: "POST",
          headers: geminiHeaders(),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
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

  function geminiUrl(model) {
    if (serverKeys) return "/api/gemini?model=" + encodeURIComponent(model);
    return "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
  }

  function geminiHeaders() {
    var headers = { "Content-Type": "application/json" };
    if (!serverKeys) headers["x-goog-api-key"] = geminiKey;
    return headers;
  }

  function showAnswer(text, kind) {
    answerBox.className = "answer" + (kind ? " is-" + kind : "");
    answerText.textContent = text;
  }

  function setBusy(value) {
    busy = value;
    askButton.disabled = value;
    $("photoOpen").disabled = value;
    document.querySelectorAll(".idea").forEach(function (b) { b.disabled = value; });
  }

  // מחזיר הודעה למשתמש, ופותח את מסך הפתיחה אם המפתח נדחה
  function chatError(result) {
    var status = result.status;
    var badKey = status === 401 || status === 403 ||
      (status === 400 && JSON.stringify(result.data).indexOf("API_KEY_INVALID") !== -1);

    if (badKey) {
      if (planDialog.open) planDialog.close();
      rejectKey("gemini");
      return "המפתח לצ'אט נדחה. צריך להחליף אותו כדי לדבר עם המדריך.";
    }
    if (status === 429) return "נגמרה המכסה לבינתיים, או ששאלתם מהר מדי. חכו דקה ונסו שוב.";
    if (status === 503) return "המדריך עמוס כרגע, כל העיר שואלת אותו. נסו שוב בעוד רגע.";
    return "משהו השתבש אצל המדריך (שגיאה " + status + "). נסו שוב.";
  }

  /* ---------- מקומות מכל העולם ---------- */
  var PLACE_JSON = '{"name":"שם בעברית","en":"name in English","cat":"food|beach|culture|nature|attraction|fun","lat":0.0,"lng":0.0,"about":"משפט בעברית","kids":"התאמה לילדים בעברית"}';

  // מנקה מקום שהגיע מ-Gemini, ומחזיר null אם חסר משהו
  function cleanPlace(raw) {
    if (!raw || !raw.name) return null;
    var lat = Number(raw.lat), lng = Number(raw.lng);
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (!lat && !lng)) return null;
    var name = String(raw.name);
    return {
      id: (name + "@" + lat.toFixed(3) + "," + lng.toFixed(3)),
      name: name, en: String(raw.en || ""), sign: name,
      cat: CATEGORY_NAMES.hasOwnProperty(raw.cat) ? raw.cat : "attraction",
      lat: lat, lng: lng,
      about: String(raw.about || ""), kids: String(raw.kids || "")
    };
  }

  function sameName(a, b) { return a.replace(/[\s\-־'"׳״]/g, "") === b.replace(/[\s\-־'"׳״]/g, ""); }

  // מוסיף מקום לעיר הנוכחית (או מחזיר את הקיים)
  function addPlaces(list) {
    var added = list.map(function (p) {
      var old = PLACES.filter(function (q) { return sameName(p.name, q.name); })[0];
      if (old) return old;
      PLACES.push(p);
      return p;
    });
    buildList();
    buildFilters();
    buildMarkers();
    refreshVisibility();
    return added;
  }

  function fitPlaces(list) {
    if (!map || !list.length) return;
    var lats = list.map(function (p) { return p.lat; });
    var lngs = list.map(function (p) { return p.lng; });
    map.fitBounds({
      north: Math.max.apply(null, lats) + 0.003, south: Math.min.apply(null, lats) - 0.003,
      east: Math.max.apply(null, lngs) + 0.003, west: Math.min.apply(null, lngs) - 0.003
    }, 60);
  }

  async function askJson(instruction, text, key) {
    var result = await requestGemini([{ role: "user", parts: [{ text: text }] }], instruction);
    if (!result.ok) throw { userMessage: chatError(result) };
    var value = extractJson(responseText(result.data), key);
    if (!value) throw { userMessage: "התשובה יצאה מבולגנת. נסו שוב." };
    return value;
  }

  function errorText(error) {
    console.error(error);
    if (error.userMessage) return error.userMessage;
    if (error.name === "AbortError") return "המדריך לא ענה בזמן. נסו שוב.";
    return "לא הצלחנו להגיע למדריך. בדקו את החיבור לאינטרנט ונסו שוב.";
  }

  function setPlaces(where, list) {
    closePlan();
    clearRoute();
    photoRun++;
    removePhotoMarker();
    $("photoCard").hidden = true;
    here = where;
    $("whereStatus").textContent = "";
    PLACES = list.slice();
    selectedId = null;
    currentFilter = "all";
    if (infoWindow) infoWindow.close();
    buildList();
    buildFilters();
    buildMarkers();
    if (map) { map.setZoom(13); map.panTo({ lat: where.lat, lng: where.lng }); }
    markQuick();
    weather = null;
    loadWeather();
  }

  async function fetchCity(city, country) {
    var cacheKey = "tlvGuide.city." + city + "|" + country;
    try {
      var saved = JSON.parse(readKey(cacheKey));
      if (saved && saved.places.length) return saved;
    } catch (e) { /* אין שמור */ }
    if (!geminiKey) throw { userMessage: "כדי לטעון עיר חדשה צריך מפתח לצ'אט." };

    var reply = await askJson(
      "אתה מדריך טיולים עולמי. החזר רק JSON: {\"city\":{\"city\":\"שם העיר בעברית\",\"country\":\"המדינה בעברית\",\"lat\":0.0,\"lng\":0.0,\"places\":[" + PLACE_JSON + "]}}\n" +
      "תן 30 מקומות אמיתיים ומוכרים בעיר ובסביבתה, מכל הקטגוריות, עם קואורדינטות מדויקות ככל האפשר. אם אין עיר כזו, החזר places ריק. אל תמציא מקומות.",
      "עיר: " + city + (country ? ", מדינה: " + country : ""), "city");
    var c = reply.city;
    var places = (c.places || []).map(cleanPlace).filter(Boolean);
    if (!places.length) throw { userMessage: "לא מצאתי עיר כזו. בדקו את השם." };
    var data = {
      where: { city: String(c.city || city), country: String(c.country || country), lat: Number(c.lat) || places[0].lat, lng: Number(c.lng) || places[0].lng },
      places: places
    };
    savePreference(cacheKey, JSON.stringify(data));
    return data;
  }

  async function goToCity(city, country) {
    if (busy || !city) return false;
    locateRun++;
    setBusy(true);
    $("whereStatus").textContent = "✈️ טסים ל" + city + "…";
    try {
      var data = await fetchCity(city, country);
      setPlaces(data.where, data.places);
      $("whereStatus").textContent = "";
      return true;
    } catch (error) {
      $("whereStatus").textContent = errorText(error);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function markQuick() {
    document.querySelectorAll("#quickCities .city").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.textContent === here.city));
    });
  }

  /* ---------- ערים מועדפות ---------- */
  function buildCities() {
    var box = $("quickCities");
    box.textContent = "";
    savedCities.forEach(function (saved) {
      var chip = element("span", "city-chip");
      var go = element("button", "city", saved.city);
      go.type = "button";
      go.title = saved.country;
      go.addEventListener("click", function () {
        $("country").value = saved.country;
        $("city").value = saved.city;
        goToCity(saved.city, saved.country);
      });
      var remove = element("button", "city-remove", "✕");
      remove.type = "button";
      remove.setAttribute("aria-label", "הסרת " + saved.city + " מהמועדפים");
      remove.addEventListener("click", function () {
        savedCities = savedCities.filter(function (c) { return c !== saved; });
        savePreference("tlvGuide.cities", JSON.stringify(savedCities));
        buildCities();
      });
      chip.appendChild(go);
      chip.appendChild(remove);
      box.appendChild(chip);
    });
    markQuick();
  }

  // שומר את העיר שכתובה בשדה, ואם הוא ריק את העיר שמוצגת
  function addCity() {
    var typed = $("city").value.trim();
    var city = typed || here.city;
    var country = typed ? $("country").value : here.country || $("country").value;
    if (!city || city === "המיקום שלכם") { $("whereStatus").textContent = "כתבו שם עיר ואז לחצו על הכפתור."; return; }
    if (!savedCities.some(function (c) { return c.city === city && c.country === country; })) {
      savedCities.push({ city: city, country: country });
      savePreference("tlvGuide.cities", JSON.stringify(savedCities));
      buildCities();
    }
  }

  function buildWhere() {
    var names;
    try { names = new Intl.DisplayNames(["he"], { type: "region", fallback: "none" }); } catch (e) { names = null; }
    var countries = [];
    if (names) {
      var abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      var skip = ["EU", "EZ", "UN", "QO", "XA", "XB", "ZZ", "AC", "CP", "DG", "EA", "IC", "TA"];
      for (var i = 0; i < 26; i++) for (var k = 0; k < 26; k++) {
        var code = abc[i] + abc[k];
        var n = skip.indexOf(code) === -1 && names.of(code);
        if (n && countries.indexOf(n) === -1) countries.push(n);
      }
    }
    if (countries.indexOf("ישראל") === -1) countries.push("ישראל");
    countries.sort(function (a, b) { return a.localeCompare(b, "he"); }).forEach(function (n) {
      $("country").appendChild(element("option", "", n));
    });
    $("country").value = "ישראל";

    buildCities();
    $("cityAdd").addEventListener("click", addCity);

    $("whereForm").addEventListener("submit", function (event) {
      event.preventDefault();
      goToCity($("city").value.trim(), $("country").value);
    });
    $("findForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      var term = $("find").value.trim();
      if (!term || busy) return;
      if (!here.city) { $("whereStatus").textContent = "קודם בחרו עיר או לחצו על \"המיקום שלי\"."; return; }
      if (!geminiKey) { $("whereStatus").textContent = "לחיפוש צריך מפתח לצ'אט."; return; }
      setBusy(true);
      $("whereStatus").textContent = "🔎 מחפש…";
      var city = here;
      try {
        var reply = await askJson(
          "החזר רק JSON: {\"places\":[" + PLACE_JSON + "]}. עד 15 מקומות אמיתיים בלבד שמתאימים לחיפוש, בעיר שצוינה. אל תמציא.",
          "עיר: " + city.city + ", " + city.country + ". חיפוש: " + term, "places");
        if (city !== here) return;
        var found = (reply.places || []).map(cleanPlace).filter(Boolean);
        if (!found.length) { $("whereStatus").textContent = "לא מצאתי. נסו מילים אחרות."; return; }
        closePlan();
        currentFilter = "all";
        fitPlaces(addPlaces(found));
        $("whereStatus").textContent = "נוספו לרשימה " + found.length + " תוצאות (בסופה).";
      } catch (error) {
        $("whereStatus").textContent = errorText(error);
      } finally {
        setBusy(false);
      }
    });
  }

  /* ---------- המיקום הנוכחי ---------- */
  function showMe() {
    if (!map || !here.me) return;
    if (meMarker) meMarker.map = null;
    meMarker = new markerClass({ map: map, position: here.me, title: "אתם כאן", zIndex: 1500,
      content: element("div", "sign is-selected", "📍 אתם כאן") });
  }

  function currentPosition() {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) { reject({ code: 0 }); return; }
      navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 15000, maximumAge: 600000 });
    });
  }

  async function locate() {
    var run = ++locateRun;
    var status = $("whereStatus");
    status.textContent = "📍 מאתר אתכם…";
    var position;
    try {
      position = await currentPosition();
    } catch (error) {
      if (run === locateRun) status.textContent = error.code === 1
        ? "אין הרשאה למיקום. אפשרו אותה בסמל שליד שורת הכתובת, או בחרו עיר."
        : "לא הצלחנו לאתר אתכם. בחרו עיר.";
      return;
    }
    // בערך קילומטר דיוק: מספיק לעיר ולמזג אוויר
    var lat = Math.round(position.coords.latitude * 100) / 100;
    var lng = Math.round(position.coords.longitude * 100) / 100;
    var city = "", country = "";
    try {
      var response = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lng + "&localityLanguage=he");
      var data = await response.json();
      city = String(data.city || data.locality || data.principalSubdivision || "");
      country = String(data.countryName || "");
    } catch (error) {
      console.error(error);
    }
    if (run !== locateRun) return;
    if (city.indexOf("תל אביב") === 0) city = "תל אביב";

    var where = { city: city || "המיקום שלכם", country: country, lat: lat, lng: lng, me: { lat: lat, lng: lng } };
    setPlaces(where, []);
    showMe();
    if (Array.prototype.some.call($("country").options, function (o) { return o.value === country; })) $("country").value = country;
    $("city").value = city;
    if (!city || busy) return;

    setBusy(true);
    status.textContent = "מחפש מקומות ב" + city + "…";
    try {
      var found = await fetchCity(city, country);
      if (run !== locateRun) return;
      setPlaces(where, found.places);
      showMe();
    } catch (error) {
      if (run === locateRun) status.textContent = errorText(error);
    } finally {
      setBusy(false);
    }
  }

  $("locate").addEventListener("click", function () { if (!busy) locate(); });

  /* ---------- מזג אוויר ושעה ---------- */
  var weather = null;     // התחזית של העיר הנוכחית
  var weatherDate = $("weatherDate");

  function describeWeather(code) {
    if (code === 0) return ["☀️", "שמיים בהירים"];
    if (code <= 2) return ["🌤️", "מעונן חלקית"];
    if (code === 3) return ["☁️", "מעונן"];
    if (code <= 48) return ["🌫️", "ערפל"];
    if (code <= 57) return ["🌦️", "טפטוף"];
    if (code <= 67 || (code >= 80 && code <= 82)) return ["🌧️", "גשם"];
    if (code <= 86) return ["🌨️", "שלג"];
    return ["⛈️", "סופת רעמים"];
  }

  function localTime() {
    if (!weather) return "";
    return new Date(Date.now() + weather.utc_offset_seconds * 1000).toISOString().slice(11, 16);
  }

  // המצב שלפיו ממליצים, כולל המתג "מה אם יורד גשם?"
  function conditions() {
    var rainTest = $("rainToggle").checked;
    if (!weather) return { known: false, rain: rainTest, windy: false, dark: false, bad: rainTest };
    var c = weather.current;
    var rain = rainTest || c.precipitation > 0 || (c.weather_code >= 51 && c.weather_code !== 71);
    var windy = c.wind_speed_10m >= 30;
    var dark = c.is_day === 0;
    return { known: true, rain: rain, windy: windy, dark: dark, bad: rain || windy || dark,
      temp: Math.round(c.temperature_2m), wind: Math.round(c.wind_speed_10m),
      sky: rainTest ? "גשם (בדיקה)" : describeWeather(c.weather_code)[1], icon: rainTest ? "🌧️" : describeWeather(c.weather_code)[0] };
  }

  function showNow() {
    var w = conditions();
    if (here.lat === null) {
      $("nowText").textContent = w.rain ? "🌧️ גשם (בדיקה)" : "📍 איפה אתם? אפשרו מיקום או בחרו עיר";
      return;
    }
    $("nowText").textContent = w.known
      ? w.icon + " " + w.temp + "°, " + w.sky + " | 🕒 " + localTime() + " ב" + here.city
      : (w.rain ? "🌧️ גשם (בדיקה)" : "אין כרגע נתוני מזג אוויר ל" + here.city);
  }

  function weatherPrompt() {
    var w = conditions();
    var text = w.known
      ? "עכשיו ב" + here.city + ": " + localTime() + ", " + w.temp + " מעלות, " + w.sky + ", רוח " + w.wind + " קמ\"ש, " + (w.dark ? "חושך" : "אור יום") + "."
      : (w.rain ? "עכשיו יורד גשם." : "אין נתוני מזג אוויר, אל תניח דבר.");
    if (w.bad) text += " אסור להמליץ על חוף או ים עכשיו.";
    return text;
  }

  function showWeather() {
    if (!weather) return;
    var d = weather.daily;
    var i = d.time.indexOf(weatherDate.value);
    if (i === -1) {
      $("weatherTitle").textContent = "מזג האוויר";
      $("weatherText").textContent = "יש תחזית רק מהיום ועד 15 ימים קדימה.";
      return;
    }
    var sky = describeWeather(d.weather_code[i]);
    var parts = weatherDate.value.split("-");
    var rain = d.precipitation_probability_max[i];
    $("weatherTitle").textContent = (i === 0 ? "היום" : Number(parts[2]) + "." + Number(parts[1])) + " ב" + here.city;
    $("weatherIcon").textContent = sky[0];
    $("weatherText").textContent = sky[1] + ", " + Math.round(d.temperature_2m_min[i]) + "° עד " + Math.round(d.temperature_2m_max[i]) + "°\n" +
      (rain === null ? "" : "סיכוי לגשם " + rain + "%, ") + "רוח עד " + Math.round(d.wind_speed_10m_max[i]) + " קמ\"ש";
  }

  async function loadWeather() {
    var city = here;
    $("weatherRetry").hidden = true;
    if (city.lat === null) {
      $("weatherText").textContent = "אפשרו מיקום או בחרו עיר כדי לראות תחזית.";
      showNow();
      return;
    }
    try {
      var response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + city.lat + "&longitude=" + city.lng +
        "&current=temperature_2m,precipitation,weather_code,wind_speed_10m,is_day" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=16");
      if (!response.ok) throw new Error("weather " + response.status);
      var data = await response.json();
      if (city !== here) return;
      data.fetched = Date.now();
      var keep = weatherDate.value;
      weather = data;
      weatherDate.min = data.daily.time[0];
      weatherDate.max = data.daily.time[data.daily.time.length - 1];
      weatherDate.value = data.daily.time.indexOf(keep) === -1 ? data.daily.time[0] : keep;
      weatherDate.disabled = false;
      showWeather();
    } catch (error) {
      console.error(error);
      if (city !== here) return;
      weather = null;
      weatherDate.disabled = true;
      $("weatherText").textContent = "לא הצלחנו לקבל את התחזית.";
      $("weatherRetry").hidden = false;
    }
    showNow();
  }

  function freshWeather() {
    return weather && Date.now() - weather.fetched < 600000 ? Promise.resolve() : loadWeather();
  }

  weatherDate.addEventListener("change", showWeather);
  weatherDate.addEventListener("click", function () {
    try { weatherDate.showPicker(); } catch (e) { /* היומן ייפתח בדרך הרגילה */ }
  });
  $("weatherRetry").addEventListener("click", loadWeather);
  setInterval(function () { freshWeather().then(showNow); }, 30000);

  /* ---------- צ'אט ---------- */
  var lastQuestion = "";

  function chatPrompt() {
    return "אתה מדריך טיולים עולמי, חביב ושנון. ענה בעברית.\n" +
      "העיר שעל המפה: " + (here.city ? here.city + ", " + here.country : "עדיין לא נבחרה, בחר עיר לפי השאלה") + ". " + weatherPrompt() + "\n" +
      "המלץ על מקום אמיתי אחד. אם השאלה מתאימה לעיר אחרת (למשל \"סופ\"ש רומנטי בצפון\"), בחר עיר והסבר למה דווקא שם.\n" +
      "בתשובה ציין איך מזג האוויר והשעה השפיעו על הבחירה. אל תמציא מחירים או שעות פתיחה.\n" +
      "החזר רק JSON: {\"reply\":{\"answer\":\"עד שלושה משפטים\",\"city\":\"שם העיר בעברית\",\"country\":\"המדינה\",\"place\":" + PLACE_JSON + "}}\n" +
      "מקומות שכבר ברשימה (השתמש באותו שם): " + PLACES.map(function (p) { return p.name; }).join(", ");
  }

  async function ask(question) {
    if (busy || !question) return;
    if (!navigator.onLine) { showAnswer("אין חיבור לאינטרנט. התחברו ושאלו שוב.", "error"); return; }

    setBusy(true);
    lastQuestion = question;
    showAnswer(LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)], "loading");
    var userTurn = { role: "user", parts: [{ text: question }] };

    try {
      await freshWeather();
      var contents = chatHistory.concat(userTurn);
      var reply, place, moved;
      // ניסיון שני רק אם הומלץ ים במזג אוויר שלא מתאים (אולי בעיר החדשה)
      for (var attempt = 0; attempt < 2; attempt++) {
        var result = await requestGemini(contents, chatPrompt());
        if (!result.ok) { showAnswer(chatError(result), "error"); return; }
        var value = extractJson(responseText(result.data), "reply");
        reply = value && value.reply;
        place = reply && cleanPlace(reply.place);
        if (!place || !reply.answer) { showAnswer("המדריך קצת התבלבל בסמטאות. נסו לשאול שוב.", "error"); return; }

        moved = reply.city && !sameName(String(reply.city), here.city);
        if (moved) {
          showAnswer("✈️ עוברים ל" + reply.city + "…", "loading");
          var data = await fetchCity(String(reply.city), String(reply.country || ""));
          setPlaces(data.where, data.places);
          await freshWeather();
        }
        if (!(place.cat === "beach" && conditions().bad)) break;
        place = null;
      }
      if (!place) { showAnswer("כרגע זה לא זמן לים (" + weatherPrompt() + ") נסו לשאול על משהו אחר.", "error"); return; }

      chatHistory.push(userTurn, { role: "model", parts: [{ text: JSON.stringify({ reply: reply }) }] });
      chatHistory = chatHistory.slice(-20);
      var answer = String(reply.answer).trim();
      showAnswer(answer, "fresh");
      questionInput.value = "";
      closePlan();
      selectPlace(addPlaces([place])[0].id);
      return answer;
    } catch (error) {
      showAnswer(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  }

  $("rainToggle").addEventListener("change", function () {
    showNow();
    if (lastQuestion && geminiKey) ask(lastQuestion); // כדי לראות את ההחלטה משתנה
  });

  /* ---------- המסלול שלי (הליכה ברחובות, OpenStreetMap) ---------- */
  var OSRM = "https://routing.openstreetmap.de/routed-foot/";
  var route = [];
  var walkLine = null;
  var routeRun = 0;

  function eraseRoute() {
    routeRun++;
    if (walkLine) walkLine.setMap(null);
    $("routeLegs").textContent = "";
  }

  function refreshRouteBox() {
    $("routeBox").hidden = !route.length;
    $("routeGo").disabled = route.length < 2;
    $("routeInfo").textContent = "המסלול שלי: " + route.map(function (id) { return findPlace(id).name; }).join(", ") +
      (route.length < 2 ? ". הוסיפו עוד עצירה." : "");
    PLACES.forEach(function (p) {
      listItems[p.id].lastChild.textContent = route.indexOf(p.id) === -1 ? "הוספה למסלול" : "הסרה מהמסלול";
    });
  }

  function clearRoute() {
    route = [];
    eraseRoute();
    refreshRouteBox();
  }

  function toggleRoute(id) {
    var i = route.indexOf(id);
    if (i !== -1) route.splice(i, 1);
    else if (route.length < 5) route.push(id);
    else { $("whereStatus").textContent = ""; $("routeInfo").textContent = "אפשר עד 5 עצירות."; return; }
    eraseRoute();
    refreshRouteBox();
  }

  function meters(a, b) {
    var r = Math.PI / 180;
    var x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }

  // מתחיל מהעצירה הראשונה ובודק את כל הסדרים (עד 4! אפשרויות)
  function bestOrder(matrix) {
    var best = null, bestCost = Infinity;
    (function walk(order, cost, left) {
      if (!left.length) { if (cost < bestCost) { best = order; bestCost = cost; } return; }
      left.forEach(function (n) {
        walk(order.concat(n), cost + matrix[order[order.length - 1]][n], left.filter(function (m) { return m !== n; }));
      });
    })([0], 0, matrix.map(function (_, i) { return i; }).slice(1));
    return best;
  }

  async function osrm(path) {
    var response = await fetch(OSRM + path);
    var data = await response.json();
    if (!response.ok || data.code !== "Ok") throw new Error("osrm " + data.code);
    return data;
  }

  function coords(list) { return list.map(function (p) { return p.lng + "," + p.lat; }).join(";"); }

  async function computeRoute() {
    var stops = route.map(findPlace);
    if (stops.length < 2) return;
    eraseRoute();
    var run = routeRun;
    $("routeInfo").textContent = "מחשב את הדרך…";
    var ordered, legs, path, estimated = false;
    try {
      var table = await osrm("table/v1/foot/" + coords(stops) + "?annotations=distance");
      ordered = bestOrder(table.distances).map(function (i) { return stops[i]; });
      var found = (await osrm("route/v1/foot/" + coords(ordered) + "?overview=full&geometries=geojson")).routes[0];
      legs = found.legs;
      path = found.geometry.coordinates.map(function (c) { return { lat: c[1], lng: c[0] }; });
    } catch (error) {
      console.error(error);
      estimated = true;
      ordered = bestOrder(stops.map(function (a) { return stops.map(function (b) { return meters(a, b); }); })).map(function (i) { return stops[i]; });
      legs = ordered.slice(1).map(function (p, i) { var d = meters(ordered[i], p) * 1.3; return { distance: d, duration: d / 1.25 }; });
      path = ordered.map(function (p) { return { lat: p.lat, lng: p.lng }; });
    }
    if (run !== routeRun) return;

    function describe(distance, duration) {
      var minutes = Math.round(duration / 60);
      return (distance / 1000).toFixed(1) + " ק\"מ, " +
        (minutes >= 60 ? Math.floor(minutes / 60) + " שע' ו-" + (minutes % 60) + " דק'" : minutes + " דק'") + " הליכה";
    }
    var total = { distance: 0, duration: 0 };
    legs.forEach(function (leg, i) {
      total.distance += leg.distance;
      total.duration += leg.duration;
      $("routeLegs").appendChild(element("li", "", ordered[i].name + " ← " + ordered[i + 1].name + ": " + describe(leg.distance, leg.duration)));
    });
    $("routeInfo").textContent = "סך הכול: " + describe(total.distance, total.duration) +
      (estimated ? " (הערכה בקו ישר, שירות המסלולים לא זמין)" : " (מסלול: © OpenStreetMap)");
    if (map && walkLine) {
      walkLine.setPath(path);
      walkLine.setMap(map);
      fitPlaces(ordered);
    }
  }

  $("routeGo").addEventListener("click", computeRoute);
  $("routeClear").addEventListener("click", clearRoute);

  /* ---------- תכנון טיול ---------- */
  var planDialog = $("planDialog");
  var planStatus = $("planStatus");

  function dayList(from, to) {
    var days = [];
    for (var t = Date.parse(from); t <= Date.parse(to) && days.length <= 30; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
    return days;
  }

  function readPlan(value, dates) {
    if (!value || !Array.isArray(value.days)) return null;
    var result = value.days.slice(0, dates.length).map(function (day, i) {
      var stops = ((day && day.stops) || []).map(function (s) {
        var place = cleanPlace(s);
        if (!place || !/^\d{1,2}:\d{2}$/.test(s.time)) return null;
        return { time: s.time.padStart(5, "0"), place: place, reason: String(s.reason || "") };
      }).filter(Boolean).sort(function (a, b) { return a.time.localeCompare(b.time); });
      return { date: dates[i], city: String(day.city || ""), travel: String(day.travel || ""), stops: stops };
    });
    return result.length === dates.length && result.every(function (d) { return d.stops.length; }) ? result : null;
  }

  function showDay(index) {
    planDay = index;
    var day = plan[index];
    selectedId = null;
    PLACES = day.stops.map(function (s) { return s.place; });
    buildList();
    buildMarkers();
    Array.prototype.forEach.call($("dayButtons").children, function (b, i) { b.setAttribute("aria-pressed", String(i === index)); });

    var list = $("stopList");
    list.textContent = "";
    var date = day.date.split("-");
    list.appendChild(element("li", "travel", Number(date[2]) + "." + Number(date[1]) + " " + day.city + (day.travel ? ". " + day.travel : "")));
    day.stops.forEach(function (stop, i) {
      var item = element("li", catClass(stop.place.cat));
      var button = element("button", "stop");
      button.type = "button";
      button.dataset.id = stop.place.id;
      button.appendChild(element("span", "stop-number", String(i + 1)));
      button.appendChild(element("span", "place-name", stop.time + " " + stop.place.name));
      button.appendChild(element("span", "stop-reason", stop.reason));
      button.addEventListener("click", function () { selectPlace(stop.place.id); });
      item.appendChild(button);
      list.appendChild(item);
    });
    refreshVisibility();
    if (infoWindow) infoWindow.close();
    drawRoute();
  }

  function drawRoute() {
    if (!map || !routeLine || !plan) return;
    var stops = plan[planDay].stops.map(function (s) { return s.place; });
    routeLine.setPath(stops.map(function (p) { return { lat: p.lat, lng: p.lng }; }));
    routeLine.setMap(map);
    fitPlaces(stops);
  }

  function openPlanView(days) {
    closePlan();
    clearRoute();
    savedPlaces = PLACES;
    plan = days;
    var buttons = $("dayButtons");
    buttons.textContent = "";
    plan.forEach(function (day, i) {
      var button = element("button", "filter", "יום " + (i + 1));
      button.type = "button";
      button.addEventListener("click", function () { showDay(i); });
      buttons.appendChild(button);
    });
    $("planView").hidden = false;
    $("filters").hidden = true;
    $("catForm").hidden = true;
    $("placeList").hidden = true;
    showDay(0);
  }

  function closePlan() {
    if (!plan) return;
    plan = null;
    PLACES = savedPlaces;
    selectedId = null;
    if (routeLine) routeLine.setMap(null);
    if (infoWindow) infoWindow.close();
    $("planView").hidden = true;
    $("filters").hidden = false;
    $("catForm").hidden = false;
    $("placeList").hidden = false;
    buildList();
    buildMarkers();
    refreshVisibility();
  }

  async function buildPlan() {
    if (busy) return;
    var form = $("planForm");
    var dates = dayList($("planFrom").value, $("planTo").value);
    if (!dates.length) { planStatus.textContent = "תאריך הסיום צריך להיות אחרי תאריך ההתחלה."; return; }
    if (dates.length > 30) { planStatus.textContent = "אפשר לתכנן עד 30 ימים בכל פעם."; return; }

    var forecast = "";
    if (weather) forecast = dates.map(function (d) {
      var i = weather.daily.time.indexOf(d);
      return i === -1 ? "" : d + ": " + describeWeather(weather.daily.weather_code[i])[1];
    }).filter(Boolean).join("; ");

    var request = "יעדים: " + $("planDest").value.trim() + "\nתאריכים: " + dates.join(", ") +
      "\nתקציב: " + form.elements.budget.value + "\nמי מגיע: " + $("planWho").value.trim() +
      "\nמה חשוב לנו: " + ($("planWishes").value.trim() || "אין בקשות מיוחדות") +
      (forecast ? "\nתחזית ל" + here.city + " בלבד: " + forecast : "");

    setBusy(true);
    $("planSubmit").disabled = true;
    planStatus.textContent = "המדריך פורס מפת עולם על השולחן…";
    try {
      var value = await askJson(
        "אתה מתכנן טיולים עולמי. בנה לו\"ז של " + dates.length + " ימים בדיוק, לפי התאריכים, כולל מעבר בין ערים ומדינות.\n" +
        "בכל יום 3 עד 4 מקומות אמיתיים, בסדר הגיוני. אל תחזור על מקום ואל תמציא מחירים. ביום גשום אל תשלח לים.\n" +
        "travel: אם עוברים עיר באותו יום, איך וכמה זמן בערך. אחרת מחרוזת ריקה.\n" +
        "החזר רק JSON: {\"days\":[{\"city\":\"\",\"travel\":\"\",\"stops\":[{\"time\":\"09:00\",\"reason\":\"משפט אחד\"," + PLACE_JSON.slice(1) + "]}]}",
        request, "days");
      if (!planDialog.open) return;
      var built = readPlan(value, dates);
      if (!built) { planStatus.textContent = "הלו\"ז יצא חלקי. נסו שוב, או בחרו פחות ימים."; return; }
      planStatus.textContent = "";
      planDialog.close();
      openPlanView(built);
      $("planView").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (error) {
      planStatus.textContent = errorText(error);
    } finally {
      setBusy(false);
      $("planSubmit").disabled = false;
    }
  }

  $("planOpen").addEventListener("click", function () {
    planStatus.textContent = "";
    var today = new Date().toLocaleDateString("sv");
    $("planFrom").min = $("planTo").min = today;
    if (!$("planFrom").value) $("planFrom").value = $("planTo").value = today;
    planDialog.showModal();
  });
  $("planCancel").addEventListener("click", function () { planDialog.close(); });
  $("planClose").addEventListener("click", closePlan);
  $("planForm").addEventListener("submit", function (event) { event.preventDefault(); buildPlan(); });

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

  /* ---------- רוחב העמודה וסגירה ---------- */
  var STORE_WIDTH = "tlvGuide.panelWidth";
  var STORE_CLOSED = "tlvGuide.panelClosed";
  var resizer = $("resizer");
  var panelToggle = $("panelToggle");

  // זו רק העדפת תצוגה: אם אי אפשר לשמור, ממשיכים בלי
  function savePreference(name, value) {
    try { window.localStorage.setItem(name, value); } catch (e) { /* לא חובה */ }
  }

  function setPanelWidth(width) {
    var max = Math.max(300, Math.min(760, window.innerWidth - 300));
    var value = Math.round(Math.min(max, Math.max(300, width)));
    app.style.setProperty("--panel-width", value + "px");
    resizer.setAttribute("aria-valuemin", "300");
    resizer.setAttribute("aria-valuemax", String(max));
    resizer.setAttribute("aria-valuenow", String(value));
    savePreference(STORE_WIDTH, String(value));
  }

  function setPanelClosed(closed) {
    app.classList.toggle("panel-closed", closed);
    var label = closed ? "פתיחת העמודה" : "סגירת העמודה";
    panelToggle.setAttribute("aria-expanded", String(!closed));
    panelToggle.setAttribute("aria-label", label);
    panelToggle.title = label;
    savePreference(STORE_CLOSED, closed ? "1" : "");
  }

  panelToggle.addEventListener("click", function () {
    setPanelClosed(!app.classList.contains("panel-closed"));
  });

  resizer.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    resizer.setPointerCapture(event.pointerId);
    app.classList.add("is-resizing");
  });
  resizer.addEventListener("pointermove", function (event) {
    // העמודה בצד ימין, ולכן הרוחב נמדד מהקצה הימני
    if (resizer.hasPointerCapture(event.pointerId)) setPanelWidth(window.innerWidth - event.clientX);
  });
  resizer.addEventListener("lostpointercapture", function () {
    app.classList.remove("is-resizing");
  });
  resizer.addEventListener("keydown", function (event) {
    var step = event.key === "ArrowLeft" ? 30 : event.key === "ArrowRight" ? -30 : 0;
    if (!step) return;
    event.preventDefault();
    setPanelWidth($("panel").getBoundingClientRect().width + step);
  });
  resizer.addEventListener("dblclick", function () { setPanelWidth(430); });

  if (readKey(STORE_WIDTH)) setPanelWidth(Number(readKey(STORE_WIDTH)) || 430);
  if (readKey(STORE_CLOSED)) setPanelClosed(true);

  /* ---------- זיהוי מקום מתמונה ---------- */
  var photoInput = $("photoInput");
  var photoMarker = null;
  var photoRun = 0;   // כדי להתעלם מתשובה לתמונה שכבר הוסרה

  var PHOTO_PROMPT =
    "זהה את המקום בעולם שבו צולמה התמונה. ענה בעברית.\n" +
    "אל תזהה אנשים ואל תתאר אותם. אם התמונה היא בעיקר של אנשים, החזר found=false.\n" +
    "אם אינך מזהה את המקום המדויק לפי מה שרואים, החזר found=false. אל תנחש.\n" +
    "החזר רק JSON: {\"result\": {\"found\": true, \"name\": \"שם המקום\", \"about\": \"שני משפטים על המקום\", " +
    "\"confidence\": \"גבוהה\" או \"בינונית\" או \"נמוכה\", \"lat\": 32.0, \"lng\": 34.8}}";

  // מקטין את התמונה לפני השליחה (וכך גם נמחקים נתוני המיקום שבקובץ)
  async function shrinkImage(file) {
    var bitmap = await createImageBitmap(file);
    var scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  function showPhotoResult(name, text, sure) {
    $("photoName").textContent = name;
    $("photoText").textContent = text;
    $("photoSure").textContent = sure || "";
  }

  function removePhotoMarker() {
    if (!photoMarker) return;
    photoMarker.map = null;
    photoMarker = null;
    if (infoWindow) infoWindow.close();
  }

  function markPhotoPlace(found) {
    if (!map) return;
    closePlan();
    var position = { lat: found.lat, lng: found.lng };
    photoMarker = new markerClass({
      map: map, position: position, title: found.name, zIndex: 2000,
      content: element("div", "sign is-selected", "📷 " + found.name)
    });
    map.setZoom(15);
    map.panTo(position);
  }

  async function identifyPhoto(file) {
    if (busy) return;
    var run = ++photoRun;
    removePhotoMarker();
    $("photoCard").hidden = false;
    $("photoPreview").hidden = true;

    var image;
    try {
      image = await shrinkImage(file);
    } catch (e) {
      showPhotoResult("לא הצלחנו לפתוח את התמונה", "נסו קובץ JPG או PNG.");
      return;
    }
    if (run !== photoRun) return;
    $("photoPreview").src = image;
    $("photoPreview").hidden = false;

    if (!navigator.onLine) {
      showPhotoResult("אין חיבור לאינטרנט", "התחברו ובחרו את התמונה שוב.");
      return;
    }

    setBusy(true);
    showPhotoResult("המדריך מצמצם עיניים…", "");
    try {
      var result = await requestGemini([{ role: "user", parts: [
        { inlineData: { mimeType: "image/jpeg", data: image.split(",")[1] } },
        { text: "איפה זה צולם?" }
      ] }], PHOTO_PROMPT);
      if (run !== photoRun) return;
      if (!result.ok) {
        showPhotoResult("הזיהוי לא הצליח", chatError(result));
        return;
      }

      var reply = extractJson(responseText(result.data), "result");
      var found = reply && reply.result;
      if (!found) {
        showPhotoResult("הזיהוי לא הצליח", "התשובה יצאה מבולגנת. נסו שוב.");
        return;
      }
      var validSpot = Math.abs(found.lat) <= 90 && Math.abs(found.lng) <= 180;
      if (found.found !== true || found.confidence === "נמוכה" || !found.name || !validSpot) {
        showPhotoResult("לא זיהיתי את המקום", "אני מעדיף לא לנחש. נסו תמונה עם נוף או בניין ברורים יותר.");
        return;
      }
      showPhotoResult(String(found.name), String(found.about || ""),
        "רמת ביטחון: " + (found.confidence === "גבוהה" ? "גבוהה" : "בינונית"));
      markPhotoPlace(found);
    } catch (error) {
      console.error(error);
      if (run === photoRun) {
        showPhotoResult("הזיהוי לא הצליח", error.name === "AbortError"
          ? "המדריך לא ענה בזמן. נסו שוב."
          : "בדקו את החיבור לאינטרנט ונסו שוב.");
      }
    } finally {
      setBusy(false);
    }
  }

  $("photoOpen").addEventListener("click", function () { photoInput.click(); });
  photoInput.addEventListener("change", function () {
    var file = photoInput.files[0];
    photoInput.value = ""; // מאפשר לבחור שוב את אותה תמונה
    if (file) identifyPhoto(file);
  });
  $("photoClose").addEventListener("click", function () {
    photoRun++;
    removePhotoMarker();
    $("photoCard").hidden = true;
  });

  /* ---------- שיחה בקול ---------- */
  var TTS_MODEL = "gemini-3.8-flash-lite-tts";
  var TTS_FALLBACK = "gemini-3.8-flash-tts";
  var micButton = $("micButton");
  var voiceStatus = $("voiceStatus");
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var voiceState = "idle";   // idle / listening / thinking / speaking
  var voiceRun = 0;          // כל לחיצה על "עצור" מבטלת את מה שבדרך
  var recognition = null;
  var player = null;

  var VOICE_LABELS = {
    listening: "🎙️ מקשיב… דברו עכשיו",
    thinking: "💭 חושב…",
    speaking: "🔊 מדבר… לחצו כדי לעצור"
  };

  function setVoiceState(state, message) {
    voiceState = state;
    micButton.dataset.state = state;
    var label = state === "idle" ? "שאלה בקול" : "עצירה";
    micButton.setAttribute("aria-label", label);
    micButton.title = label;
    var text = message || VOICE_LABELS[state] || "";
    voiceStatus.textContent = text;
    voiceStatus.dataset.state = state;
    voiceStatus.hidden = !text;
  }

  function stopVoice() {
    voiceRun++;
    if (recognition) { recognition.abort(); recognition = null; }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (player) { player.pause(); player = null; }
    setVoiceState("idle");
  }

  function hebrewVoice() {
    if (!window.speechSynthesis) return null;
    return window.speechSynthesis.getVoices().filter(function (v) {
      return /^(he|iw)([-_]|$)/i.test(v.lang);
    })[0] || null;
  }
  hebrewVoice(); // טוען מראש את רשימת הקולות

  function finishedSpeaking(run, message) {
    if (run === voiceRun) setVoiceState("idle", message);
  }

  // קול של הדפדפן אם יש עברית, ואחרת קול של Gemini
  async function speak(text, run) {
    var voice = hebrewVoice();
    if (voice) {
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.onend = function () { finishedSpeaking(run); };
      // אם קול הדפדפן נכשל, עוברים לקול של Gemini
      utterance.onerror = function () { if (run === voiceRun) speakWithGemini(text, run); };
      setVoiceState("speaking");
      window.speechSynthesis.speak(utterance);
      return;
    }
    speakWithGemini(text, run);
  }

  async function speakWithGemini(text, run) {
    setVoiceState("thinking", "💭 מכין את הקול…");
    try {
      var models = [TTS_MODEL, TTS_FALLBACK];
      var audio = null;
      for (var i = 0; i < models.length && !audio; i++) {
        var response = await fetch(
          geminiUrl(models[i]),
          {
            method: "POST",
            headers: geminiHeaders(),
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: text }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: { voiceConfig: { voice: "Kore" } }
              }
            })
          }
        );
        if (run !== voiceRun) return;
        if (!response.ok) continue;
        var data = await response.json();
        audio = data.candidates[0].content.parts[0].inlineData;
      }
      if (run !== voiceRun) return;
      if (!audio) throw new Error("no audio");

      player = new Audio("data:audio/wav;base64," + audio.data);
      player.onended = function () { finishedSpeaking(run); };
      setVoiceState("speaking");
      await player.play();
    } catch (error) {
      console.error(error);
      finishedSpeaking(run, "לא הצלחתי להשמיע. התשובה כתובה למעלה.");
    }
  }

  var MIC_ERRORS = {
    "not-allowed": "אין הרשאה למיקרופון. לחצו על הסמל ליד שורת הכתובת ואשרו.",
    "service-not-allowed": "הדפדפן חוסם זיהוי דיבור. נסו ב-Chrome.",
    "audio-capture": "לא נמצא מיקרופון במחשב.",
    "no-speech": "לא שמעתי כלום. לחצו ונסו שוב.",
    "network": "זיהוי הדיבור צריך אינטרנט. בדקו את החיבור."
  };

  function listen() {
    if (!Recognition) {
      setVoiceState("idle", "הדפדפן הזה לא מזהה דיבור. נסו ב-Chrome.");
      return;
    }
    if (busy) return;

    var run = ++voiceRun;
    var heard = "";
    var problem = "";
    recognition = new Recognition();
    recognition.lang = "he-IL";
    recognition.interimResults = true;

    recognition.onresult = function (event) {
      heard = Array.prototype.map.call(event.results, function (r) { return r[0].transcript; }).join("");
      questionInput.value = heard;
    };
    recognition.onerror = function (event) {
      problem = MIC_ERRORS[event.error] || "לא הצלחתי לשמוע. נסו שוב.";
    };
    recognition.onend = async function () {
      if (run !== voiceRun) return;
      recognition = null;
      var question = heard.trim();
      if (problem || !question) {
        setVoiceState("idle", problem || MIC_ERRORS["no-speech"]);
        return;
      }
      setVoiceState("thinking");
      voiceStatus.textContent = "💭 שאלתם: \"" + question + "\". חושב…";
      var answer = await ask(question);
      if (run !== voiceRun) return;
      if (answer) speak(answer, run);
      else setVoiceState("idle");
    };

    try {
      recognition.start();
      questionInput.value = "";
      setVoiceState("listening");
    } catch (error) {
      console.error(error);
      setVoiceState("idle", "לא הצלחתי להפעיל את המיקרופון. נסו שוב.");
    }
  }

  micButton.addEventListener("click", function () {
    if (voiceState === "idle") listen();
    else stopVoice();
  });

  /* ---------- אינטרנט ---------- */
  function updateOnline() { $("offlineBanner").hidden = navigator.onLine; }
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);

  /* ---------- התחלה ---------- */
  buildList();
  buildFilters();
  buildWhere();
  loadWeather();
  updateOnline();

  // באתר המפתחות מגיעים מהשרת. ב-Live Server אין שרת, ולכן נשאר מסך המפתחות
  async function useServerKeys() {
    try {
      var response = await fetch("/api/config");
      if (!response.ok) return;
      var config = await response.json();
      if (!config.mapsKey || !config.gemini) return;
      serverKeys = true;
      mapsKey = config.mapsKey;
      geminiKey = "server";
      document.querySelectorAll("[data-open-gate]").forEach(function (b) { b.hidden = true; });
    } catch (e) { /* אין שרת */ }
  }

  function start() {
    if (!mapsKey && !geminiKey) {
      openGate();
      return;
    }
    locate();

    if (mapsKey) {
      loadMap();
    } else {
      showMapMessage("חסר מפתח למפה", "הצ'אט והרשימה עובדים. כדי לראות את המפה צריך להדביק גם מפתח למפה.", "להוסיף מפתח למפה");
    }

    if (!geminiKey) {
      $("chatLive").hidden = true;
      $("chatMissing").hidden = false;
    }
  }

  useServerKeys().then(start);
})();
