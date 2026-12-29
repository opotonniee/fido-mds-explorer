'use strict';
/* globals x509, type, imageFormatter, darkImageFormatter, imageTag, e, newE, onReady, statEvent, dottedCamelCaseToWords, 
   CustomTable, fetchJson, LAST_MDS_UPDATE, vendors */

let table;
let cert;
let mdsJson;
const DEFAULT_PAGE_TITLE = document.title;

function getVendor(aaid) {
  let vendorId = aaid ? aaid.substring(0,4) : undefined;
  let vendorName = vendorId ? vendors[vendorId.toUpperCase()] : undefined;
  return vendorName ? vendorName : "??";
}

const cpy = typeof navigator.clipboard?.writeText === "function" ?
  "<span title='Copy to clipboard' class='cpy'>📋</span>" : "";

// ---

function certificate(obj) {
  let certHtml = "<ul>";
  try {
    obj = obj.replace(/[ \r\n]/gm, ''); // discard spaces and line breaks

    cert = new x509.X509Certificate(obj);

    let b64Cert = encodeURIComponent(btoa(obj));
    let decoderUrl = "https://gchq.github.io/CyberChef/#recipe=Parse_X.509_certificate('Base64')&input=" + b64Cert;
    let certSubject = '<a href="' + decoderUrl + '" target="blank">' + cert.subject + '</a>';

    certHtml += stringify({ "Subject": certSubject});
    certHtml += stringify({ "Issuer": cert.issuer});
    certHtml += stringify({ "Not Before": cert.notBefore});
    certHtml += stringify({ "Not After": cert.notAfter});
    certHtml += stringify({ "Serial Number": cert.serialNumber});
    certHtml += stringify({ "Public Key": {
      "Algorithm": cert.publicKey.algorithm,
      "Value": cert.publicKey.rawData,
    }});
    certHtml += stringify({ "Signature": {
      "Algorithm": cert.signatureAlgorithm,
      "Value": cert.signature,
    }});
  } catch (error) {
    certHtml += error;
  }
  certHtml += "</ul>";
  return certHtml;
}

function stringify(obj) {
  if (type(obj) === "Function") {
    return "<span>function</span>";
  } else if (type(obj) === "Undefined") {
    return "<span>undefined</span>";
  } else  if (type(obj) === "Null") {
    return "<span>null</span>";
  } else if (type(obj) === "Number" || type(obj) === "Boolean") {
    return obj;
  } else if (type(obj) === "String") {
    return '"' + obj + '"';
  } else if (type(obj) === "Date") {
    return '"' + obj.toGMTString() + '"';
  } else if (type(obj) === "Array") {
    return '<ol>' + obj.map(function (o) { return "<li>" + stringify(o) + "</li>\n"; }).join("") + '</ol>\n';
  } else if (type(obj)  === "ArrayBuffer") {
    return cpy + " <span class='buffer'>" + [...new Uint8Array(obj)].map(x => x.toString(16).padStart(2, '0')).join('') + "</span>";
  } else if (type(obj) === "Object") {
    var result = [];
    Object.keys(obj).forEach(function (key) {
      let val;

      // specific decodings:

      // Icon
      if (["icon", "iconDark", "providerLogoLight", "providerLogoDark"].includes(key)) {
        val = imageTag(obj[key], dottedCamelCaseToWords(key));

      // Certificates
      } else if (key == "attestationRootCertificates") {
        val = '<ol>' + obj[key].map(function (o) { return "<li>" + certificate(o) + "</li>"; }).join("") + '</ol>\n';
      } else if ((key == "certificate") || (key == "batchCertificate")) {
        val = certificate(obj[key]) + '\n';

      // AAID
      } else if (key == "aaid") {
        val = '"' + obj[key] + '" <span class="vendor">(' + getVendor(obj[key]) + ')</span>';

      // generic decoding
      } else {
        val = stringify(obj[key]);
      }

      if (val !== null) {
          result.push('<li><strong>' + key + '</strong>: ' + val + "</li>\n");
      }
    });
    return "<ul>" + result.join("") + "</ul>\n";
  }
}


function authrName(metadataStatement) {
  return metadataStatement.friendlyNames?.["en-US"] || metadataStatement.description;
}

function showAuthr(json, statSource) {
  const name = authrName(json.metadataStatement);
  e("#mds").hidden = true;
  e("#authr").hidden = false;
  e("#authr-name").innerText = name;
  statEvent(name, statSource);
  document.title = name;
  e("#authr-json").innerHTML = stringify(json);
  for (let item of document.querySelectorAll(".cpy")) {
    item.addEventListener("click",(event) => {
      const COPIED = "Copied to clipboard...";
      let elt = event.target.parentNode.querySelector(".buffer");
      let v = elt.textContent;
      if (v != COPIED) {
        elt.textContent = COPIED;
        navigator.clipboard.writeText(v);
        setTimeout(() => {
          elt.textContent = v;
        }, 2000);
      }
    });
  }
}

function clickAuthr(e, cell) {
  history.pushState({"authr": cell.getData()}, "View", "#view");
  showAuthr(cell.getData(), "click");
}

e("#authr-close").addEventListener("click", function() {
  if (history.length > 1) {
    history.back();
  } else {
    document.location.href = location.protocol + "//" + location.host + location.pathname;
  }
});

function isMatchingFilter(headerValue, values, exact = false) {
  if (headerValue == "") {
    return true; // if empty: no filter
  }
  // Case-insensitive substring matching
  const lowerHeaderValue = String(headerValue).toLowerCase();
  return values.some(v => {
    const lowerV = String(v).toLowerCase();
    if (exact) {
      return lowerV == lowerHeaderValue;
    } else {
      return lowerV.includes(lowerHeaderValue);
    }
  });
}

function filterCertifs(headerValue, rowValue/*, rowData, filterParams*/) {
  let values = [];
  for (let val of rowValue) {
    values.push(val.status);
  }
  return isMatchingFilter(headerValue, values, true);
}

function filterIds(headerValue, rowValue/*, rowData, filterParams*/) {
  let res = true; // default to true if no protocol family matches
  if (rowValue.protocolFamily == "fido2") {
    res = isMatchingFilter(headerValue, [rowValue.aaguid]);
  } else if (rowValue.protocolFamily == "uaf") {
    res = isMatchingFilter(headerValue, [rowValue.aaid]);
  } else if (rowValue.protocolFamily == "u2f") {
    res = isMatchingFilter(headerValue, rowValue.attestationCertificateKeyIdentifiers);
  }
 return res;
}

function filterUserVerifs(headerValue, rowValue/*, rowData, filterParams*/) {
  let values = [];
  for (let val1 of rowValue) {
    for (let val2 of val1) {
      values.push(val2.userVerificationMethod);
    }
  }
  return isMatchingFilter(headerValue, values, true);
}

function filterHasImage(headerValue, rowValue) {
  if (headerValue === "Yes") {
    return Boolean(rowValue);
  }
  if (headerValue === "No") {
    return !rowValue;
  }
  return true;
}

function formatListValues(values) {
  return (values || []).map((value) => value).join("<br>");
}

onReady(async () => {
  mdsJson = await fetchJson("js/mds.json");
  if (mdsJson) {
    console.log(mdsJson);
  } else {
    e("#mds-error").hidden = false;
  }
  e("#mds-loading").hidden = true;

  if (LAST_MDS_UPDATE) {
    e("#last-update-date").innerText = new Date(LAST_MDS_UPDATE).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
    });
    e(".last-update").hidden = false;
  }
  e("#mds").hidden = false;

  // Fill filtering drop downs with entries's values
  let statuses = [],
    protocols = [],
    uvs = [],
    attachments = [],
    transports = [],
    kprots = [],
    algos = [];
  for (let e of mdsJson.entries) {
    Object.defineProperty(e, "name", { value: authrName(e.metadataStatement) });
    for (let s of e.statusReports) {
      if (s.status && !statuses.includes(s.status)) {
        statuses.push(s.status);
      }
    }
    if (!protocols.includes(e.metadataStatement.protocolFamily)) {
      protocols.push(e.metadataStatement.protocolFamily);
    }
    for (let uv of e.metadataStatement.userVerificationDetails || []) {
      for (let uvd of uv || []) {
        if (uvd?.userVerificationMethod && !uvs.includes(uvd.userVerificationMethod)) {
          uvs.push(uvd.userVerificationMethod);
        }
      }
    }
    for (let a of e?.metadataStatement?.attachmentHint || []) {
      if (!attachments.includes(a)) {
        attachments.push(a);
      }
    }
    for (let t of e?.metadataStatement?.authenticatorGetInfo?.transports || []) {
      if (!transports.includes(t)) {
        transports.push(t);
      }
    }
    for (let kp of e?.metadataStatement?.keyProtection || []) {
      if (!kprots.includes(kp)) {
        kprots.push(kp);
      }
    }
    for (let alg of e?.metadataStatement?.authenticationAlgorithms || []) {
      if (!algos.includes(alg)) {
        algos.push(alg);
      }
    }
  }
  [statuses, protocols, uvs, attachments, transports, kprots, algos].forEach((values) => values.sort());

  const formatStringList = function(cell) {
    const items = cell.getValue() || [];
    return formatListValues(items);
  };

  const formatCertificationList = function(cell) {
    return (cell.getValue() || []).map((value) => value.status).join("<br>");
  };

  const formatVerificationList = function(cell) {
    return (cell.getValue() || [])
      .flatMap((line) => line || [])
      .map((value) => value.userVerificationMethod)
      .join("<br>");
  };

  const formatMetadataId = function(cell) {
    let item = cell.getValue();
    let sep = "";
    let res = "?";
    if (item.protocolFamily == "fido2") {
      res = item.aaguid;
    } else if (item.protocolFamily == "uaf") {
      res = item.aaid;
    } else if (item.protocolFamily == "u2f") {
      res = "";
      for (let value of item.attestationCertificateKeyIdentifiers) {
        res += sep + value; sep = "<br>";
      }
    }
    return res;
  };

  table = new CustomTable("#mds-table", {
    data: mdsJson.entries,
    columns: [
      {
        title: "Name",
        field: "name",
        sorter: true,
        headerFilter: true,
        headerFilterNormalize: CustomTable.trimLower,
        formatter: function(cell/*, formatterParams, onRendered*/) {
          let name = cell.getValue();
          return `<span class='clickable notranslate' translate='no' title='${name}'>${name}</a>`;
        },
        cellClick: clickAuthr,
        isHidable: true
      },
      {
        title: "Protocol",
        field: "metadataStatement.protocolFamily",
        sorter: true,
        headerFilter: "list",
        headerFilterParams: { values: protocols },
        isHidable: true
      },
      {
        title: "Icon",
        field: "metadataStatement.icon",
        formatter: imageFormatter,
        headerFilter: "list",
        headerFilterParams: { values: ["Yes", "No"], ariaLabel: "Filter icon presence" },
        headerFilterFunc: filterHasImage,
        isHidable: true
      },
      {
        title: "Icon D.",
        field: "metadataStatement.iconDark",
        formatter: darkImageFormatter,
        headerFilter: "list",
        headerFilterParams: { values: ["Yes", "No"], ariaLabel: "Filter dark icon presence" },
        headerFilterFunc: filterHasImage,
        visible: false,
        isHidable: true
      },
      {
        title: "Certification",
        field: "statusReports",
        formatter: formatCertificationList,
        headerFilter: "list",
        headerFilterParams: { values: statuses },
        headerFilterFunc: filterCertifs,
        isHidable: true
      },
      {
        title: "ID",
        field: "metadataStatement",
        headerFilter: true,
        headerFilterNormalize: CustomTable.trimLower,
        tooltip: function(e, cell){
          let
            item = cell.getValue(),
            map = {
              fido2: "aaguid",
              u2f: "attestationCertificateKeyIdentifiers",
              uaf: "aaid"
            },
            field = map[item.protocolFamily];
          return field ? field : "?";
        },
        formatter: formatMetadataId,
        headerFilterFunc: filterIds,
        isHidable: true
      },
      {
        title: "User Verif.",
        field: "metadataStatement.userVerificationDetails",
        formatter: formatVerificationList,
        headerFilter: "list",
        headerFilterParams: { values: uvs },
        headerFilterFunc: filterUserVerifs,
        visible: false,
        isHidable: true
      },

      {
        title: "Attachment",
        field: "metadataStatement.attachmentHint",
        formatter: formatStringList,
        headerFilter: "list",
        headerFilterParams: { values: attachments },
        visible: false,
        isHidable: true
      },

      {
        title: "Transports",
        field: "metadataStatement.authenticatorGetInfo.transports",
        formatter: formatStringList,
        headerFilter: "list",
        headerFilterParams: { values: transports },
        visible: false,
        isHidable: true
      },

      {
        title: "Key Prot.",
        field: "metadataStatement.keyProtection",
        formatter: formatStringList,
        headerFilter: "list",
        headerFilterParams: { values: kprots },
        visible: false,
        isHidable: true
      },
      {
        title: "Algorithms",
        field: "metadataStatement.authenticationAlgorithms",
        formatter: formatStringList,
        headerFilter: "list",
        headerFilterParams: { values: algos },
        visible: false,
        isHidable: true
      },

      {
        title: "Updated",
        field: "timeOfLastStatusChange",
        sorter: true,
        headerFilter: true,
        headerFilterNormalize: CustomTable.trimLower,
        isHidable: true
      }
    ],
    onUpdate: function () {
      e("#table-size").innerText = document.querySelectorAll("#mds-table tbody tr:not([hidden])").length;
    }
  });

  e(".table-footer span").innerText = mdsJson.legalHeader;
  e("#serial").innerText = mdsJson.no || "";

  window.addEventListener('popstate', (event) => {
    if (e("#authr").checkVisibility()) {
      e("#mds").hidden = false;
      e("#authr").hidden = true;
      document.title = DEFAULT_PAGE_TITLE;
    } else if (event.state && event.state.authr) {
      showAuthr(event.state.authr, "back"); // ??
    }
  });

  let searchedAuthr, searchBy;
  if (location.search) {
    const params = new URLSearchParams(location.search);
    const paramHandler = {
      "aaguid": (entry, val) => entry?.aaguid === val,
      "ackId": (entry, val) => entry?.attestationCertificateKeyIdentifiers?.includes(val),
      "aaid": (entry, val) => entry?.aaid === val,
      "x5c": (entry, val) => entry?.metadataStatement?.attestationRootCertificates?.includes(val),
    }
    if (params.size > 0) {
      const query = params.keys().toArray()[0];
      const searchedVal = params.get(query);
      const qHandler = paramHandler[query];
      for (const entry of mdsJson.entries) {
        if (qHandler(entry, searchedVal)) {
          searchedAuthr = entry;
          searchBy = "?" + query;
          break;
        }
      }
    }
    if (searchedAuthr) {
      showAuthr(searchedAuthr, searchBy);
    } else {
      alert("The authenticator your are looking for was not found");
      window.location = "."
    }
  } else {

    let fewColumns = [ "Name", "Protocol", "Icon", "ID", "Updated" ];
    let allColumns = table.getColumns();
    const initialColumnVisibility = Object.fromEntries(
      Object.entries(allColumns).map(([title, column]) => [title, column.getDefinition().visible !== false])
    );
    const initialColumnsSelection = e("#shown-columns").value;

    for (let colTitle in allColumns) {
      e("#shown-columns").appendChild(newE("option", { value: colTitle }, "+ " + colTitle));
    }

    e("#shown-columns").addEventListener("change", () => {
      let selectElement = e("#shown-columns");
      let selected = selectElement.value;

      if (selected == "few") {
        // Only show fewColumns
        for (let colTitle in allColumns) {
          const op = fewColumns.includes(colTitle) ? "show" : "hide";
          allColumns[colTitle][op]();
        }
      } else if (selected == "all") {
        // Show all columns
        for (let c in allColumns) {
          allColumns[c].show();
        }
      } else {
        // Show selected columns
        if (allColumns[selected]) {
          allColumns[selected].show();
          // the new column may change row height
        }
      }
    });

    e("#reset-table").addEventListener("click", () => {
      table.clearFilters();
      for (const [title, visible] of Object.entries(initialColumnVisibility)) {
        allColumns[title][visible ? "show" : "hide"]();
      }
      e("#shown-columns").value = initialColumnsSelection;
    });
  }
});
