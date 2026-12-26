/**
 * What the app knows about the photo. In Telegram both parts exist already: ImageContentAnalysis finds the text and its boxes,
 * and messages.translateText gives the translation.
 */
export type Box = [number, number, number, number];
export type Line = {
  text: string;
  /** Box of every character in photo pixels: left, top, right, bottom. */
  chars: Box[];
  /** Translation in pieces. The number is the character whose paint the piece takes. */
  to: [string, number][];
};

export const SIGN: Line[] = [
  { text: '注意', to: [['CAUTION', 0]],
    chars: [[745, 317, 843, 426], [1065, 316, 1166, 426]] },
  { text: '瀬底港・瀬底大橋下', to: [['Near Sesoko Port and Bridge', 0]],
    chars: [[489, 443, 585, 532], [592, 443, 688, 532], [698, 447, 794, 534], [830, 471, 862, 503], [899, 445, 995, 534], [1002, 445, 1099, 534], [1105, 447, 1198, 536], [1216, 448, 1313, 539], [1324, 452, 1413, 536]] },
  { text: '周辺は潮流が速いため', to: [['the current is strong', 0]],
    chars: [[443, 559, 532, 648], [546, 561, 641, 647], [654, 563, 742, 645], [750, 559, 843, 648], [853, 560, 951, 650], [955, 562, 1047, 647], [1059, 561, 1155, 649], [1171, 574, 1255, 647], [1267, 567, 1357, 651], [1372, 567, 1463, 651]] },
  { text: '遊泳危険区域です', to: [['UNSAFE', 0], [' TO SWIM', 4]],
    chars: [[355, 680, 500, 836], [502, 680, 648, 838], [652, 680, 794, 836], [803, 680, 945, 839], [963, 693, 1093, 839], [1103, 687, 1251, 843], [1262, 698, 1400, 836], [1411, 692, 1544, 843]] },
  { text: '本部港湾管理事務所', to: [['Motobu Port Office', 0]],
    chars: [[679, 853, 736, 917], [744, 853, 801, 916], [807, 854, 863, 916], [871, 854, 927, 919], [936, 853, 989, 917], [999, 856, 1054, 917], [1064, 855, 1118, 918], [1126, 856, 1184, 919], [1190, 857, 1247, 919]] },
];
