import type { GameState, ItemId } from "../game/types.ts";

export const items: Record<ItemId, { name: string; description: (state: GameState) => string[] }> = {
  ring: {
    name: "戒指",
    description: state => state.flags.enteredInn
      ? ["你将戒指凑近旅馆的灯光。内侧有一行极细小的字迹：", "艾米莉，I love you forever。"]
      : ["从村庄遗迹里拾到的戒指，表面沾着一点泥土。", "内侧似乎刻着字，可这里光线太暗，暂时看不清。"],
  },
  portrait: {
    name: "全家福画像",
    description: () => ["一幅从半塌的小屋中找到的小画像，画中人笑得很幸福。", "画框背面有稚嫩的笔迹：艾米莉的全家福，1682。"],
  },
  silverKey: {
    name: "银白色钥匙",
    description: state => ["从井中的木桶里取出的钥匙。表面温润，看不出明显的锈迹。", state.flags.basementUnlocked ? "它打开了旅馆地下室的门。" : "你还不知道它能打开哪一扇门。"],
  },
  roomKey: {
    name: "客房钥匙",
    description: () => ["前台小姐交给你的普通铜钥匙，钥匙牌上写着你的房号。", "它能打开二楼那间分给你的客房。"],
  },
  oldLedger: {
    name: "旧账本",
    description: () => ["从前台抽屉中找到的旧账本，页角已经磨软。", "其中一页记着：为了迎接婚庆，厨房要赶制蛋糕、猪肉香肠，还要准备几大桶啤酒。"],
  },
  bronzeKey: {
    name: "古铜色钥匙",
    description: () => ["在隔壁客房虚掩的衣柜里找到的古铜色钥匙。", "钥匙齿很短，不像是用来开客房门的。"],
  },
  adultPhoto: {
    name: "旧合影",
    description: state => [state.flags.portraitSeen
      ? "画中的女孩已长大。她与一位男人站在一起，眉眼仍像那幅写着 1682 年的画像。"
      : "一位女子与一位男人站在一起。你觉得女子有些眼熟。",
    "背面写着：他终于向我表白了，还送我一枚亲手做的戒指。"],
  },
  doorWedge: {
    name: "锻铁门楔",
    description: state => ["从劳埃德的方位暗匣中取出的厚重铁楔，手工锻打的凹痕尚在，尾部带着一只铁环。", "楔尖能塞入厚重木门下方，抵住门扇，防止它自行合拢。", state.flags.edwardPlanHeard
      ? "爱德华说，旅馆的大门总会自己合上。这是他原本打算带走的东西。"
      : "它比寻常门挡沉得多，像是专为一扇难以撑住的门准备的。"],
  },
  samTally: {
    name: "山姆的肉铺账条",
    description: state => ["一张沾着油渍的羊皮记账条。山姆记下婚宴只带来了半扇野猪；雪封之后，地窖却不断多出纹理深暗、带甜味的鹿肉。", "越来越密的记号下面，他用暗红墨水写着：“未见猎人。”", state.flags.nightKitchenSeen && (state.breakfast === "eaten" || state.flags.breakfastEaten)
      ? "这与我看见的夜厨野猪、尝到的早餐鹿肉正好对上；账条没有写出那些鹿肉究竟从何而来。"
      : state.flags.edwardReasonHeard
      ? "爱德华让我来看山姆的账条。他说雪封之后食物反而越来越多，纸上的记号印证了这种异常。"
      : "雪封了山路，却没有断掉这份无人送来的肉食。账条没有写出它们的来源。"],
  },
  edwardNote: {
    name: "爱德华的折页便条",
    description: state => ["从现实二楼 204 门缝里抽出的折页便条，纸纤维已经百年泛黄，急促的笔迹仍能辨认。", "“门会自己合拢，唯有铁楔可挡。她还笑着，舍不得走。若后人拾此，切莫久留。——爱德华”", state.flags.edwardReasonHeard
      ? "我亲眼看见他把这页纸塞进镜中门框的木缝。回到现实，同一处木缝里竟留下了它老去的样子。"
      : "纸上的告诫指向那扇会自行合拢的大门，落款是爱德华。"],
  },
};
