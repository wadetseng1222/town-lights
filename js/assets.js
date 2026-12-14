/* ============================================================
   美術素材設定檔
   ------------------------------------------------------------
   想把某張圖換成自己畫的 png：
   1. 把 png 放進 assets 資料夾（例如 assets/battery.png）
   2. 把下面對應那一行的檔名改掉（例如 "assets/battery.png"）
   3. 存檔後重新整理網頁
   建議尺寸與注意事項請看「素材替換說明.md」。
   ============================================================ */
var ASSETS = {
  // 背景
  bg_town:     "assets/bg_town.svg",      // 首頁、地圖的夜晚小鎮背景（1200×700）
  bg_board:    "assets/bg_board.svg",     // 接電路的工作檯（1000×600）

  // 電路零件
  battery:     "assets/battery.svg",      // 電池：左邊是負極（－），右邊凸起是正極（＋）（200×90）
  bulb_off:    "assets/bulb_off.svg",     // 燈泡：不亮（160×190）
  bulb_dim:    "assets/bulb_dim.svg",     // 燈泡：比較暗
  bulb_on:     "assets/bulb_on.svg",      // 燈泡：正常亮
  bulb_bright: "assets/bulb_bright.svg",  // 燈泡：非常亮
  bulb_broken: "assets/bulb_broken.svg",  // 燈泡：壞掉

  // 角色
  electrician: "assets/electrician.svg",  // 主角小電工（200×240）
  master:      "assets/master.svg",       // 老師傅：前導說明與操作教學（120×120）
  client_1:    "assets/client_1.svg",     // 第 1 關委託人：麵包店阿姨（120×120）
  client_2:    "assets/client_2.svg",     // 第 2 關委託人：書店老闆
  client_3:    "assets/client_3.svg",     // 第 3 關委託人：小妹妹
  client_4:    "assets/client_4.svg",     // 第 4 關委託人：老爺爺
  client_5:    "assets/client_5.svg",     // 第 7 關委託人：阿姨
  client_6:    "assets/client_6.svg",     // 第 8 關委託人：鎮長
  client_7:    "assets/client_7.svg",     // 第 6 關委託人：露營的哥哥
  client_8:    "assets/client_8.svg",     // 第 5 關委託人：公園的警衛伯伯

  // 地圖與圖示
  house_dark:  "assets/house_dark.svg",   // 還沒過關的房子（160×160）
  house_lit:   "assets/house_lit.svg",    // 過關後亮燈的房子
  star_on:     "assets/star_on.svg",      // 得到的星星（100×100）
  star_off:    "assets/star_off.svg",     // 還沒得到的星星
  lock:        "assets/lock.svg",         // 關卡上鎖（100×100）
  warn_short:  "assets/warn_short.svg",   // 短路警告（120×120）
  badge:       "assets/badge.svg"         // 全部過關的徽章（200×220）
};
