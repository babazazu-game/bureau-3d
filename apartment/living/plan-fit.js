// Plan corrections for the furniture that replaced the first layout.
export function fitPlan(plan){
  plan.circles.push([771,1104,18]);
  plan.furniture.push([692,690,783,759],[532,714,570,752]);
  plan.furniture=plan.furniture.filter(([x,y])=>!(y===1754&&x===815||y===1728.5));
  plan.furniture.push([1001,1745,1085,1924],[991,1869,1002,1908],
    [812,1756,849,1910],[937,1676,1085,1679],[666,1393,778,1426],[856,1849,904,1897],
    [796,1345,802,1426],[272,686,305,764],[382,702,412,732],
    [311,1206,364,1231],[364,1260,409,1275]);
}
