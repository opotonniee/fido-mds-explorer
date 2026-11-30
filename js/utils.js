/* eslint-disable no-unused-vars */
/* globals CustomTable */
'use strict';

function type(obj) {
  return Object.prototype.toString.call(obj).match(/.* (.*)\]/)[1];
}

function dottedCamelCaseToWords(str) {
  return str.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[\._-]/g, ' ');
}

function imageTag(src, alt) {
  return src ? "<img src='" + src + "' alt='" + (alt || "logo") + "'>" : "";
}

function imageFormatter(cell/*, formatterParams, onRendered*/) {
  cell.getElement().classList.add("img");
  return imageTag(cell.getValue(), dottedCamelCaseToWords(cell.getField()));
}
function darkImageFormatter(cell/*, formatterParams, onRendered*/) {
  cell.getElement().classList.add("img", "dark");
  return imageTag(cell.getValue(), dottedCamelCaseToWords(cell.getField()));
}


// --- DOM/JS helper

function e(selector) {
  return document.querySelector(selector);
}

function newE(tag, attributes, html) {
  let el = document.createElement(tag);
  for (let a in attributes) {
    el.setAttribute(a, attributes[a]);
  }
  el.innerHTML = html;
  return el;
}

const onReady = (callback) => {
  if (document.readyState != "loading") callback();
  else document.addEventListener("DOMContentLoaded", callback);
}

// Table filtering helpers
function matchesFilter(value, filter) {
  return (!filter) || CustomTable.trimLower(value).includes(CustomTable.trimLower(filter));
}

// Anonymous usage stats
function statEvent(name, title) {
  console.debug(`${name}${title ? ` - ${title}` : ""}`)
  if (window?.goatcounter?.count && !window.goatcounter.no_onload) {
    window.goatcounter.count({
      path: name,
      title: title,
      event: true,
    });
  }
}

async function fetchJson(url) {
  let res;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Response status: ${response.status}`);
    }
    res = await response.json();
  } catch (error) {
    console.error(error.message);
  }
  return res;
}
