"use strict";

// Only the two interactive pages load this file. All inputs are local.
const byId = id => document.getElementById(id);
const money = new Intl.NumberFormat("en-IE", {
  style: "currency", currency: "EUR", minimumFractionDigits: 2
});
function procurement() {
  const slider = byId("weight");
  const rows = Array.from(byId("policies").rows);
  const average = (a,b,w) => Number(a) * (1-w) + Number(b) * w;
  function refresh() {
    const w = slider.valueAsNumber / 100;
    byId("percent").textContent = slider.value + "%";
    const costs = rows.map(row => {
      const d = row.dataset;
      const cost = average(d.base,d.stress,w);
      const fill = average(d.fillBase,d.fillStress,w);
      // Shortage rates are integer counts out of 5,000 weeks in each setting.
      const stress = slider.valueAsNumber;
      const count = Math.round(d.shortBase*5000)*(100-stress) + Math.round(d.shortStress*5000)*stress;
      const shortagePercent = Math.round(count/50)/100;
      row.cells[1].textContent = money.format(cost);
      row.cells[2].textContent = (fill*100).toFixed(2) + "%";
      row.cells[3].textContent = shortagePercent.toFixed(2) + "%";
      return cost;
    });
    const best = Math.min(...costs);
    rows.forEach((row,i) => row.classList.toggle("best", costs[i] === best));
    const difference = costs[3]-costs[2];
    const direction = difference < 0 ? "less" : "more";
    byId("finding").textContent = "At " + slider.value + "% stress weight, the risk-aware plan costs "
      + money.format(Math.abs(difference)) + " " + direction
      + " per week on average than the minimum expected cost plan.";
  }
  slider.addEventListener("input",refresh);
  document.querySelectorAll("button[data-weight]").forEach(button => {
    button.addEventListener("click", () => { slider.value=button.dataset.weight; refresh(); });
  });
  refresh();
}
function sellers() {
  const controls = ["state","category","orders"].map(byId);
  const rows = Array.from(byId("groups").rows);
  function refresh() {
    const [state,category,min] = controls.map(control=>control.value);
    const matches = rows.filter(row => {
      const d = row.dataset;
      row.hidden = Boolean((state && d.state!==state) || (category && d.category!==category)
        || Number(d.orders)<Number(min));
      return !row.hidden;
    });
    const first = matches[0];
    byId("finding").textContent = first
      ? matches.length + (matches.length===1 ? " group matches. " : " groups match. ")
        + first.dataset.state + " / " + first.dataset.category + " has the highest top-three share at "
        + first.querySelector(".share").textContent + " across " + first.dataset.orders + " delivered orders."
      : "No groups match these filters. Lower the order minimum or reset the filters.";
    byId("seller-table").hidden = !first;
  }
  controls.forEach(control=>control.addEventListener("change",refresh));
  byId("clear").addEventListener("click",()=>{ controls.forEach(c=>c.selectedIndex=0); refresh(); });
  refresh();
}
if (byId("weight")) procurement();
if (byId("groups")) sellers();

