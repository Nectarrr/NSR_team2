// The map combines the shared exchanges and all three pathway alternatives.
// Each pair is written in sender-to-receiver order.
export const overview = [
  {label:"Medical alert", alert:true, links:[["ship","mrcc"]]},
  {label:"Case & clinical data", links:[["ship","tmas"],["mrcc","tmas"]]},
  {label:"Remote assessment", activity:"tmas"},
  {label:"Advice, urgency & destination", links:[["tmas","ship"],["tmas","mrcc"]]},
  {label:"Weather & ice briefing", links:[["weather","mrcc"],["weather","aviation"]]},
  {label:"Tasking, availability & ETA", links:[["mrcc","aviation"],["aviation","mrcc"],["flight","mrcc"]]},
  {label:"Response decision", links:[["mrcc","tmas"]]},
  {label:"Icebreaker rendezvous", links:[["mrcc","ice"],["ice","mrcc"]]},
  {label:"Icebreaker treatment plan", links:[["tmas","ice"]]},
  {label:"Flight plan & acceptance", links:[["aviation","clearance"],["clearance","aviation"]]},
  {label:"Evacuation notice", links:[["mrcc","ship"]]},
  {label:"Hospital acceptance & pre-alert", links:[["mrcc","hospital"],["hospital","mrcc"]]},
  {label:"Transfer & onboard care", physical:[["ship","ice"]], activity:"ice"},
  {label:"Direct or icebreaker pickup", physical:[["ship","directPickup"],["ice","icePickup"]], activity:"aviation"},
  {label:"Escorted flight & handover", physical:[["directPickup","flight"],["icePickup","flight"],["flight","hospital"]],
    links:[["flight","hospital"]]},
  {label:"Medical supply delivery", links:[["mrcc","hospital"],["hospital","mrcc"],["mrcc","ice"],["ship","mrcc"]],
    physical:[["hospital","ice"],["ice","ship"]]},
  {label:"Onboard care & follow-up", links:[["ship","tmas"],["tmas","ship"]], activity:"ship"},
];

export function overviewConnections() {
  const connections = new Map();
  for (const [i, entry] of overview.entries()) {
    for (const [kind, pairs] of [[entry.alert ? "alert" : "info",entry.links],["physical",entry.physical]]) {
      for (const [from,to] of pairs || []) {
        const key = [kind,...[from,to].sort()].join("/");
        if (!connections.has(key)) connections.set(key,{kind,from,to,numbers:new Set(),twoWay:false});
        const connection = connections.get(key);
        connection.numbers.add(i+1);
        if (connection.from !== from) connection.twoWay = true;
      }
    }
  }
  return [...connections.values()];
}
