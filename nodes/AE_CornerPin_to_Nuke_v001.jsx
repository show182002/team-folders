// AE_CornerPin_to_Nuke_v001.jsx
// 用法：喺 AE timeline select 一個或多個 Corner Pin / CC Power Pin effect
//       （或者 select 個 layer，會搵晒佢入面嘅 pin），然後 File > Scripts > Run Script File
// 輸出：Nuke 17 CornerPin2D paste text，彈窗顯示 + copy 去 clipboard + 存 .nk
(function () {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) { alert("請先開住個 comp"); return; }

    var startStr = prompt("AE comp 第 0 格 = Nuke 第幾格？", "1001");
    if (startStr === null) return;
    var nukeStart = parseInt(startStr, 10);
    if (isNaN(nukeStart)) nukeStart = 1001;

    var CP = { match: "ADBE Corner Pin",
               keys: ["ADBE Corner Pin-0001","ADBE Corner Pin-0002","ADBE Corner Pin-0003","ADBE Corner Pin-0004"] };
    var PP = { match: "CC Power Pin",
               keys: ["CC Power Pin-0002","CC Power Pin-0003","CC Power Pin-0004","CC Power Pin-0005"] };
    // 次序：TL, TR, BL, BR

    function typeOf(fx) {
        if (fx.matchName === CP.match) return CP;
        if (fx.matchName === PP.match) return PP;
        return null;
    }

    // 收集 effect
    var jobs = [];
    var layers = comp.selectedLayers;
    for (var i = 0; i < layers.length; i++) {
        var L = layers[i], picked = [];
        var sp = L.selectedProperties;
        for (var j = 0; j < sp.length; j++) {
            var p = sp[j];
            while (p && !typeOf(p) && p.parentProperty) p = p.parentProperty;
            if (p && typeOf(p)) picked.push(p);
        }
        if (picked.length === 0) {
            var fxs = L.property("ADBE Effect Parade");
            if (fxs) for (var k = 1; k <= fxs.numProperties; k++)
                if (typeOf(fxs.property(k))) picked.push(fxs.property(k));
        }
        var seen = {};
        for (var m = 0; m < picked.length; m++) {
            var id = picked[m].propertyIndex;
            if (seen[id]) continue; seen[id] = 1;
            jobs.push({ layer: L, fx: picked[m] });
        }
    }
    if (jobs.length === 0) { alert("搵唔到 Corner Pin / CC Power Pin。請 select 個 effect 或 layer。"); return; }

    function r4(v) { return Math.round(v * 10000) / 10000; }

    function isAnim(props) {
        for (var i = 0; i < props.length; i++)
            if (props[i].numKeys > 0 || props[i].expressionEnabled) return true;
        return false;
    }

    var fd = comp.frameDuration;
    var out = "set cut_paste_input [stack 0]\nversion 17.0 v1\n";

    for (var n = 0; n < jobs.length; n++) {
        var L = jobs[n].layer, fx = jobs[n].fx, T = typeOf(fx);
        var w = L.width, h = L.height;
        var props = [];
        for (var c = 0; c < 4; c++) props.push(fx.property(T.keys[c]));
        // Nuke: to1=BL, to2=BR, to3=TR, to4=TL
        var order = [2, 3, 1, 0];
        var anim = isAnim(props);

        var f0 = Math.max(0, Math.round(L.inPoint / fd));
        var f1 = Math.min(Math.round(comp.duration / fd) - 1, Math.round(L.outPoint / fd) - 1);

        if (n > 0) out += "push $cut_paste_input\n";
        out += "CornerPin2D {\n";
        for (var q = 0; q < 4; q++) {
            var pr = props[order[q]];
            if (!anim) {
                var v = pr.value;
                out += " to" + (q + 1) + " {" + r4(v[0]) + " " + r4(h - v[1]) + "}\n";
            } else {
                var cx = "{curve", cy = "{curve";
                for (var f = f0; f <= f1; f++) {
                    var v2 = pr.valueAtTime(f * fd, false);
                    var nf = nukeStart + f;
                    cx += " x" + nf + " " + r4(v2[0]);
                    cy += " x" + nf + " " + r4(h - v2[1]);
                }
                out += " to" + (q + 1) + " {" + cx + "} " + cy + "}}\n";
            }
        }
        out += " invert false\n";
        out += " from1 {0 0}\n from2 {" + w + " 0}\n from3 {" + w + " " + h + "}\n from4 {0 " + h + "}\n";
        var lbl = (L.name + "\\nAE: " + fx.name).replace(/"/g, "'");
        out += " label \"" + lbl + "\"\n";
        out += " selected true\n xpos " + (n * 150) + "\n ypos 0\n}\n";
    }

    // 存檔
    var base = app.project.file ? app.project.file.parent : Folder.desktop;
    var nk = new File(base.fsName + "/" + comp.name.replace(/[^A-Za-z0-9_\-]/g, "_") + "_CornerPin2D_v001.nk");
    nk.encoding = "UTF-8"; nk.lineFeed = "Unix";
    nk.open("w"); nk.write(out); nk.close();

    // clipboard
    var copied = false;
    try {
        var tmp = new File(Folder.temp.fsName + "/ae2nuke_cp.txt");
        tmp.encoding = "UTF-8"; tmp.open("w"); tmp.write(out); tmp.close();
        if ($.os.indexOf("Windows") !== -1)
            system.callSystem('cmd.exe /c clip < "' + tmp.fsName + '"');
        else
            system.callSystem('cat "' + tmp.fsName + '" | pbcopy');
        copied = true;
    } catch (e) {}

    // 彈窗
    var win = new Window("dialog", "AE → Nuke CornerPin2D");
    win.add("statictext", undefined, (copied ? "已 copy 去 clipboard，" : "") + "已存：" + nk.fsName);
    var et = win.add("edittext", undefined, out, { multiline: true, scrolling: true });
    et.preferredSize = [700, 400];
    win.add("button", undefined, "OK", { name: "ok" });
    win.show();
})();
